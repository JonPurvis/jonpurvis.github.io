---
title: Porting laravel-shopify to Laravel Rust
slug: porting-laravel-shopify-to-laravel-rust
date: 2026-12-06T18:00:00.000Z
tags:
  - development
  - packages
feature_image: >-
  https://images.unsplash.com/photo-1614535683569-129faaa108f7?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=2000
feature_image_credit:
  name: Alex Quezada
  profile_url: https://unsplash.com/@alex_quezada?utm_source=jonathanpurvis&utm_medium=referral
  unsplash_url: https://unsplash.com/photos/weathered-metal-surface-with-rust-DHbw4hYyiu8?utm_source=jonathanpurvis&utm_medium=referral
excerpt: >-
  Laravel shipped a Rust framework this week, so I spent the weekend finding out whether
  laravel-shopify could come along with it. Two crates, a real store, billing, and a long list of
  things I learnt about Shopify, Rust and Laravel Rust on the way.
---

<!-- Never use the — character (em dash). Prefer commas, colons, or a normal hyphen (-). -->

On 1 December Laravel launched [Laravel Rust](https://laravel.com/rust/docs/installation), a beta of Laravel for Rust. It has the things you would expect: routes, middleware, models, migrations, queues, a cache, an HTTP client, Inertia, and a package system with service providers. It even ships agent skills inside the app skeleton.

I co-maintain [kyon147/laravel-shopify](https://github.com/Kyon147/laravel-shopify), the package most of my Shopify apps run on. So the obvious question was whether it could be ported. Not as a thought experiment, but as a real crate you could `cargo add`, install on a real store and charge a merchant with.

This weekend I found out. By Sunday night I had a working Laravel Rust package, a framework-agnostic Shopify client underneath it, a sample app installed on one of my development stores, and billing ported. This is a long one, because most of what I learnt was in the details.

## The shape of it

laravel-shopify sits on top of [gnikyt/Basic-Shopify-API](https://github.com/gnikyt/Basic-Shopify-API), which does the actual talking to Shopify. I kept that split, so the repository is a Cargo workspace with three members:

```
crates/shopify-app-core/   # the Basic-Shopify-API equivalent, no Laravel in sight
crates/laravel-shopify/    # the Laravel Rust package: provider, middleware, models, migrations
sample-app/                # a Laravel Rust app with Inertia, React and Polaris
```

I did look at existing Rust Shopify crates before writing my own. [shopify-sdk](https://docs.rs/shopify-sdk) is the closest. It has OAuth, token exchange, expiring token refresh, GraphQL and webhook registration. But it had a few hundred downloads and a single maintainer, I could not confirm that it validated ID tokens or verified webhook HMACs, and it has no billing helpers. Those are the parts I care about most.

When I actually listed what an embedded app needs from Basic-Shopify-API, it was short:

- verify ID tokens (what Shopify used to call session tokens)
- exchange an ID token for an access token
- refresh expiring offline tokens
- make GraphQL calls that cope with throttling
- verify HMAC signatures on webhooks, admin URLs and app proxy requests

That is a few hundred lines on top of `hmac`, `sha2`, `base64` and `serde_json`. Owning it is cheaper than working around someone else's gaps.

## A client that does not pick an HTTP client

The most important decision in the core crate was that it does not send HTTP requests itself. It defines a trait and lets whoever uses it decide how requests leave the building:

```rust
pub trait Transport: Send + Sync + 'static {
    fn send(
        &self,
        request: HttpRequest,
    ) -> impl Future<Output = Result<HttpResponse, Error>> + Send;
}
```

`HttpRequest` and `HttpResponse` are plain structs: a method, a URL, headers and a body, and a status, headers and buffered bytes on the way back. There is a `reqwest` feature with a `ReqwestTransport` for anyone using the crate on its own ([reqwest](https://docs.rs/reqwest) is Rust's most popular HTTP client, and yes, that's how it's spelt), but the Laravel package doesn't use it.

The package implements `Transport` with Laravel Rust's own HTTP client instead:

```rust
impl Transport for LaravelTransport {
    async fn send(&self, request: HttpRequest) -> Result<HttpResponse, Error> {
        let mut pending = match request.method {
            Method::Get => client::get(request.url),
            Method::Post => client::post(request.url),
        };
        for (name, value) in &request.headers {
            pending = pending.header(name, value);
        }
        if let Body::Json(value) = request.body {
            pending = pending.json(value);
        }

        let response = pending
            .send()
            .await
            .map_err(|e| Error::Transport(e.to_string()))?;

        Ok(HttpResponse {
            status: response.status().as_u16(),
            headers: /* copied across */,
            body: response.bytes().to_vec(),
        })
    }
}
```

The reason is testing. Laravel Rust has `client::fake()`, which works the way `Http::fake()` does in PHP. Because every Shopify call goes through the framework's client, every Shopify call can be faked in a feature test, including the ones buried three layers down in token refresh. If the core crate had hard-wired `reqwest`, none of that would be possible without mocking traits by hand.

## Verifying ID tokens by hand

Every request an embedded app makes to its own backend carries an ID token, a JWT signed with HS256 using the app's client secret. I verify it without a JWT library, because the rules are narrow and I wanted every one of them visible:

```rust
let header: Header = decode_json(header)?;
// Check the algorithm before anything else, so `none` and asymmetric
// algorithms never reach the signature check.
if header.alg != "HS256" {
    return Err(Error::InvalidSessionToken("unexpected algorithm"));
}

let signature = URL_SAFE_NO_PAD.decode(signature)?;
let mut mac = Hmac::<Sha256>::new_from_slice(credentials.api_secret.as_bytes())?;
mac.update(signing_input.as_bytes());
mac.verify_slice(&signature)?;

let claims: Claims = decode_json(payload)?;
if claims.aud != credentials.api_key { /* audience is not this app */ }
if claims.exp.saturating_add(leeway) <= now { /* expired */ }
if claims.nbf > now.saturating_add(leeway) { /* not yet valid */ }

// `iss` is https://{shop}/admin and `dest` is https://{shop}. They must agree.
```

A few things worth calling out:

- **The algorithm check comes first.** The classic JWT mistakes (accepting `alg: none`, or being tricked into treating a public key as an HMAC secret) both happen when the header decides how the signature is checked. Here the header can only say yes or no.
- **`verify_slice` is constant time.** Comparing the signature with `==` would leak timing information.
- **There is a five-second leeway** on `exp` and `nbf`, because Shopify's clock and your server's clock will disagree, and ID tokens only live for a minute.
- **`iss` and `dest` must name the same shop.** Both are parsed into a `ShopDomain` type that only accepts `*.myshopify.com` hostnames, so nothing downstream ever handles a raw, unvalidated shop string.

The tests include Shopify's own published examples for webhook and app proxy signatures, so the HMAC code is checked against something I didn't write.

## Installing without OAuth

Kyon's package installs apps through the OAuth redirect at `/authenticate`. New embedded apps don't need to. With Shopify-managed installation, Shopify installs the app and grants the scopes from `shopify.app.toml` before your code ever runs. The first request your backend sees already has an ID token, and you swap it for an access token with [token exchange](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens/token-exchange):

```
POST https://{shop}/admin/oauth/access_token

client_id, client_secret,
grant_type=urn:ietf:params:oauth:grant-type:token-exchange,
subject_token={id token},
subject_token_type=urn:ietf:params:oauth:token-type:id_token,
requested_token_type=urn:shopify:params:oauth:token-type:offline-access-token,
expiring=1
```

That `expiring=1` matters. Expiring offline tokens are now the default for new public apps, so I made them the default in the package. You get an access token that lasts about an hour and a refresh token that lasts about ninety days. Anyone who read my post on [application-only access tokens](/shopify-application-only-access-tokens/) knows I have some scar tissue around this, so the refresh path got more care than anything else.

## Refreshing tokens without logging shops out

The trap with Shopify's refresh tokens is that they rotate. Once you use the new refresh token, the old one is invalidated. Picture a web request and a queue worker both noticing that the access token is about to expire. Both refresh. One of them stores a pair of tokens Shopify has already thrown away, and the shop is logged out.

So refreshes are single-flight per shop, using a cache lock:

```rust
async fn refresh_when(
    &self,
    shop: &Shop,
    needs_refresh: impl Fn(&Shop) -> bool,
) -> laravel::Result<Shop> {
    cache::lock(&format!("shopify:refresh:{}", shop.domain), 30.seconds())?
        .block(15.seconds())
        .get(async || {
            // Another process may have refreshed while this one waited for the lock.
            let current = Shop::find_or_fail(shop.id).await?;
            if !needs_refresh(&current) {
                return Ok(current);
            }

            let refresh_token = /* the stored, decrypted refresh token */;
            let refreshed = self
                .core
                .refresh_token(&current.shop_domain()?, &refresh_token)
                .await?;
            self.store_token(&current.shop_domain()?, &refreshed).await
        })
        .await
}
```

The re-read inside the lock is the important line. Without it, the second process would wait patiently for the lock and then refresh anyway, with a token that the first process has just made useless. With it, the second process finds a fresh token and leaves.

This only works because Laravel Rust's locks on the database cache store work across processes, not just across tasks in one process. The web server and the queue worker are different processes, so an in-memory mutex would have been useless.

The access token is refreshed when it is within five minutes of expiring (configurable), so callers just ask for an Admin client and never think about it:

```rust
let admin = shopify.admin(&shop).await?; // refreshes first if it needs to
```

## GraphQL that waits its turn

Shopify's GraphQL Admin API is rate limited by query cost, not request count. Every response tells you what the query cost, how many points you have left and how fast they come back:

```json
"extensions": {
  "cost": {
    "requestedQueryCost": 52,
    "actualQueryCost": 12,
    "throttleStatus": {
      "maximumAvailable": 2000,
      "currentlyAvailable": 1988,
      "restoreRate": 100
    }
  }
}
```

Basic-Shopify-API handles throttling with its `api_deferrer` and stores. In Rust I could make it a pure function of the response. When a query is throttled, the client works out how long it will take for enough points to come back, and waits that long:

```rust
let wait = body.cost().map(|cost| {
    let missing = cost.requested_query_cost - cost.throttle_status.currently_available;
    Duration::from_secs_f64(
        (missing / cost.throttle_status.restore_rate.max(1.0)).clamp(0.0, 60.0),
    )
});
let delay = wait.unwrap_or_default().max(policy.backoff(attempt));
```

My first draft of that delay was a tangle of nested `match` arms. Written out, it reduces to "the larger of what the bucket needs and the normal backoff", which is what it says now. The rest of the retry policy is ordinary: a `429` honours `Retry-After`, `5xx` responses and transport failures back off exponentially (500 ms doubling up to 10 seconds, four attempts), and any other `4xx` fails straight away, because retrying a bad request just gets you the same bad request.

`RetryPolicy::immediate(n)` exists purely for tests, so a throttling test doesn't actually sleep.

## Tokens encrypted at rest

Laravel Rust models support `Encrypted<T>` columns, encrypted with `APP_KEY`. Kyon's package stores access tokens in plain text by default. Here it is free:

```rust
#[model]
pub struct Shop {
    pub id: u64,
    pub domain: String,
    #[serde(skip)]
    pub access_token: Option<Encrypted<String>>,
    pub scope: Option<String>,
    pub access_token_expires_at: Option<Timestamp>,
    #[serde(skip)]
    pub refresh_token: Option<Encrypted<String>>,
    pub refresh_token_expires_at: Option<Timestamp>,
    pub installed_at: Option<Timestamp>,
    pub uninstalled_at: Option<Timestamp>,
    // ...
}
```

The `#[serde(skip)]` is there so tokens never end up in an Inertia prop or a JSON response by accident. The migration uses `text` rather than `string` for those columns, because ciphertext is longer than the token it hides.

## The middleware

The heart of the package is `verify_shopify`. Every request has to prove who it is with an ID token, and it can arrive in three ways:

1. **A `fetch` from the frontend** carries `Authorization: Bearer {token}`, which App Bridge adds automatically.
2. **The first page load** inside the admin carries `?id_token=` in the query string.
3. **A page load without a token** (a refresh, a deep link) is redirected to a tiny bounce page that loads App Bridge, gets a token and reloads with it.

When the token is missing or invalid, what happens next depends on who asked. A page load gets the bounce page. Anything else gets a `401` with `X-Shopify-Retry-Invalid-Session-Request: 1`, which tells App Bridge to fetch a fresh token and retry the request on its own. Once the token checks out, the middleware finds the shop (installing it through token exchange if this is its first visit) and hands it to the handler.

How it hands it over is the first place Laravel Rust differs from Laravel PHP. Kyon's package logs the shop in as the authenticated user through its own auth guard. Laravel Rust packages can't register auth guards, so the middleware puts the shop on the request instead:

```rust
request.extensions_mut().insert(ShopifySession {
    shop,
    session_token: session,
});
```

Handlers then take the session as an argument and never touch the token. Because every request carries a signed token, routes behind this middleware need neither a session nor CSRF protection. That turns out to matter, for a reason I'll come to.

### Being allowed in the iframe

Laravel Rust sends `X-Frame-Options: SAMEORIGIN` on every response by default, which would stop the Shopify admin from framing the app at all. Browsers ignore `X-Frame-Options` when there is a CSP `frame-ancestors` directive, so the middleware sets one per shop:

```
Content-Security-Policy: frame-ancestors https://{shop}.myshopify.com https://admin.shopify.com;
```

I wasn't certain that would win until it loaded inside the real admin. It did.

### The cookie problem I sidestepped

Laravel Rust lets you set `SameSite=None` on the session cookie, but not `Partitioned` (CHIPS). Inside a third-party iframe, Safari in particular will not keep an unpartitioned cookie, so anything relying on the session (flash messages, Inertia validation errors) may quietly not work inside the admin. Token-per-request auth means the package itself doesn't need a session. Apps built on it should know the gap is there.

## Where Inertia caught me out

The sample app is the Laravel Rust starter: Inertia v3, React 19 and TypeScript, with Shopify's Polaris web components. I assumed App Bridge would attach the ID token to Inertia's requests, the same way it does for everything else.

It doesn't. App Bridge patches `fetch`. Inertia v3 sends its visits with `XMLHttpRequest`. So every Inertia visit would have reached the server with no token, been treated as a page load, and been bounced. The fix is to add the token yourself, using Inertia's request hook:

```ts
import { createInertiaApp, http } from '@inertiajs/react';

// App Bridge adds an ID token to every `fetch` the app makes to its own backend,
// but Inertia sends its requests with XMLHttpRequest, so attach the token ourselves.
http.onRequest(async (config) => ({
    ...config,
    headers: { ...config.headers, Authorization: `Bearer ${await shopify.idToken()}` },
}));
```

Anyone using the package with Inertia needs that snippet. The middleware also checks for the `X-Inertia` header when deciding whether a request is a page load, so an Inertia visit with a bad token gets a retryable `401` rather than an HTML redirect it can't follow.

One more papercut: TypeScript refused `<ui-title-bar>`. `@shopify/app-bridge-types` declares its custom elements on the global `JSX` namespace, but React 19 reads intrinsic elements from `React.JSX`. A four-line declaration file bridges the two:

```ts
declare module 'react' {
    namespace JSX {
        interface IntrinsicElements {
            'ui-title-bar': globalThis.JSX.IntrinsicElements['ui-title-bar'];
        }
    }
}
```

## Getting it into a real store

Up to this point everything was tested with Shopify faked: install, token refresh, uninstall, the mandatory GDPR webhooks, and a real server answering curl. That proves the logic. It doesn't prove the iframe, App Bridge's reload, or that Shopify agrees with my reading of its docs.

I didn't expect the Shopify CLI to be able to create an app without the browser, but it can. After `shopify auth login`, this created a new app in the Dev Dashboard without a single prompt:

```bash
shopify app init --name "Rusty (JP)" --organization-id <id> --template none --no-input
```

I ran it in a scratch folder so it didn't drop a template project into the repo, then pointed the sample app's `shopify.app.toml` at the new client ID. The client ID and secret went into `.env`, read with `shopify app env show` and written straight into the file, so the secret was never printed in a terminal.

`shopify app dev` needs to know how to start the backend, which is what `shopify.web.toml` is for. Mine runs a small script that starts the Laravel Rust server on the port the CLI hands it, plus a queue worker for webhooks. `shopify app dev` also runs happily with `--store` and `--no-input`, which made it easy to run in the background and watch the logs.

The first load inside the admin worked. App Bridge fetched a token, the page reloaded with it, the backend exchanged it, and the shop was stored with an expiring offline token and a refresh token. I'd say I wasn't surprised, but I was a bit.

I then made the sample app look like Kyon's default page, the thin Raleway "Laravel & Shopify" heading anyone who has used the package will recognise, retitled "Laravel Rust & Shopify".

## Billing, through GraphQL

With the core flow working, the biggest gap between this and Kyon's package was billing, so that's what Sunday went on.

Kyon's billing uses the REST `recurring_application_charges` and `application_charges` endpoints. REST is legacy for new public apps, so the port keeps Kyon's behaviour, tables and routes but talks to Shopify's GraphQL Billing API:

```graphql
mutation appSubscriptionCreate(
  $name: String!, $returnUrl: URL!, $trialDays: Int, $test: Boolean,
  $lineItems: [AppSubscriptionLineItemInput!]!
) {
  appSubscriptionCreate(name: $name, returnUrl: $returnUrl, trialDays: $trialDays,
                        test: $test, lineItems: $lineItems) {
    appSubscription { id }
    confirmationUrl
    userErrors { field message }
  }
}
```

One-time charges use `appPurchaseOneTimeCreate`, and usage charges use `appUsageRecordCreate` against the subscription's usage line item. A nice side effect is that GraphQL subscriptions are active as soon as the merchant approves them. The REST flow needed a separate activate call; this one doesn't.

What got ported:

- **`plans` and `charges` tables**, with recurring and one-time plans, 30-day or annual intervals, trial days, capped amounts and terms for usage pricing, a test flag, and an `on_install` default plan. Charges are soft-deleted. Shops gained `plan_id`, `freemium` and `grandfathered`.
- **`/billing/{plan?}`** creates the charge and sends the whole admin window (not just the iframe) to Shopify's approval page.
- **`/billing/process/{plan}`** is where Shopify sends the merchant back. It fetches the charge and checks that it actually matches the plan: name, price, trial days, capped amount, return URL and test flag. Only then does it record the charge, cancel the previous plan's charge, move the shop on to the new plan and dispatch `PlanActivated`. Without that check, a merchant could approve a cheaper charge and come back with a different plan ID in the URL.
- **`/billing/usage-charge`** accepts Kyon's signed usage-charge form, with the signature checked by a helper in the core crate.
- **The `billable` middleware** sends shops without a plan to billing, unless they're freemium or grandfathered. A page load gets a redirect, an Inertia visit gets a full-page visit, and any other frontend request gets a `402`:

```rust
Json(serde_json::json!({ "forceRedirectUrl": url }))
```

- **Uninstalling** cancels the plan and soft-deletes the shop's charges, and reinstalling restores them.

I added one thing Kyon doesn't have, `SHOPIFY_BILLING_CURRENCY`, because Kyon always charges in USD.

### Days are dates, not durations

Kyon's charge helpers (days left in a trial, when the current billing period ends) count calendar days. My first version counted whole 24-hour periods between timestamps, and a test caught it straight away: a few seconds after a trial started, the count was already a day short, because six days and 23 hours rounds down to six. Both approaches are defensible, but parity means matching the original, so they're dates now.

### A future that wasn't Send

This was the most Rust-specific error of the weekend. The billing process handler built a redirect query string with `url::form_urlencoded::Serializer`, then awaited a database call, then used the serialiser again. The compiler refused: the handler's future wasn't `Send`.

Laravel Rust runs handlers on a multi-threaded runtime, so a handler's future can move between threads at any `.await`. Anything alive across an `.await` has to be `Send`. `Serializer` holds an optional encoding override, which is a reference to a `dyn Fn` with no `Sync` bound, and that makes the serialiser neither `Send` nor `Sync`. The fix was simply to build the query string after the last `.await`, so the serialiser never lives across one. In PHP this category of bug doesn't exist. In Rust it is a compile error rather than a production incident, which is the right way round.

### The fakes that weren't faking

This is the bug I'm most glad I found. In Laravel Rust, `client::fake()` returns a guard, and the fake only lasts as long as the guard does. Drop it and real requests come back. Six of my billing tests did this:

```rust
// Wrong: the guard is dropped at the semicolon, so nothing is faked.
client::fake().with("*/graphql.json", approved_subscription(&plan, 1));

// Right: bind it for the length of the test.
let http = client::fake().with("*/graphql.json", approved_subscription(&plan, 1));
```

The first run of those tests sent real requests to `example.myshopify.com` with a dummy access token. They all came back `401` and created nothing, so no harm done. But they were real HTTP requests leaving a test suite that was supposed to be sealed.

The framework had warned me. `HttpFake` is `#[must_use]`, and the compiler's note said exactly this: bind it to a name, because dropping it restores real requests, and `let _ = ..` drops it straight away. Tests still compile and run with warnings, though. Treating warnings as errors in CI would have stopped the run, and it is now on my list.

## What I think of Laravel Rust so far

It feels like Laravel. A package is a crate with a `ServiceProvider` that registers routes, middleware, migrations, config, commands, events and views, and an app installs it with `cargo add` and one `providers.add(...)` line. The sample app's tests are HTTP feature tests (`app.get(...).await.assert_ok()`) with fakes for the HTTP client and the queue, and they read like Pest tests with more punctuation.

The things that impressed me:

- **`Encrypted<T>` model columns**, which made encrypting tokens a type change.
- **Cache locks that work across processes**, which made single-flight token refresh straightforward.
- **`client::fake()` with callbacks**, so one fake can answer each GraphQL operation differently by looking at the request body.
- **The docs ship with the crate.** Because the framework is pre-1.0, it was the version-matched docs in the dependency source I trusted, not my memory of Laravel PHP.

And the rough edges:

- **It's beta.** Any minor release can break the public API, so expect some churn.
- **Packages can't register auth guards**, which is why the shop lives on the request.
- **There are no partitioned cookies**, which matters for anything embedded in an iframe.
- **`X-Frame-Options: SAMEORIGIN` is on by default**, which is the right default, but every embedded-app package will have to work around it.
- **It needs Rust 1.99 or newer.** I was on 1.95, so the first command of the weekend was `rustup update`.

## What's next

Billing was the biggest gap, but plenty of Kyon's package is still missing: `VerifyScopes`, a command to refresh expiring offline tokens before their ninety days run out, the remaining events, the app proxy middleware, online tokens, per-shop webhook registration, application-only access tokens and the config options. After that comes the housekeeping I've been putting off: CI, a coverage target, a first commit, and a decision about the name before anything goes on crates.io.

None of this is published yet. When it is, it'll get its own post, and it'll be as close to laravel-shopify as Rust allows.
