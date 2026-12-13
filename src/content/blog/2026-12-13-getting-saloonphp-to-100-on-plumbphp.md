---
title: Getting SaloonPHP to 100/100 on PlumbPHP
slug: getting-saloonphp-to-100-on-plumbphp
date: 2026-12-13T18:00:00.000Z
tags:
  - development
  - packages
  - saloonphp
feature_image: >-
  https://images.unsplash.com/photo-1694827893591-af9b80361599?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=2000&h=1125
feature_image_credit:
  name: Kelsey Todd
  profile_url: https://unsplash.com/@sparkledump?utm_source=jonathanpurvis&utm_medium=referral
  unsplash_url: https://unsplash.com/photos/a-pair-of-copper-pipes-sitting-on-top-of-a-wall-c5aW5Xy-O7c?utm_source=jonathanpurvis&utm_medium=referral
excerpt: >-
  PlumbPHP scores PHP packages on security, maintenance and ecosystem health. Most of the SaloonPHP
  packages were sat in the 70s, so I worked through the list and got all eight of them to 100.
---

<!-- Never use the — character (em dash). Prefer commas, colons, or a normal hyphen (-). -->

I've written a few times this year about security, from [dealing with our first security advisories](/the-github-security-advisory-process/) on SaloonPHP to [Laravel Moat](/laravel-moat/). Earlier this month I spent some time on it again, this time using a fairly new tool I really like called [PlumbPHP](https://plumbphp.dev).

Plumb scans PHP packages and gives each one a score out of 100. If you're choosing a package, it's a quick way to see how well it's looked after. If you maintain one, it's even more useful, because it gives you a really nice list of things your package should be doing.

<figure class="bookmark-card">
<a class="bookmark-card-link" href="https://plumbphp.dev/packages/saloonphp" target="_blank" rel="noopener noreferrer">
<div class="bookmark-card-content">
<div class="bookmark-card-title">saloonphp packages on Plumb</div>
<div class="bookmark-card-description">Scores for every SaloonPHP package, covering security, maintenance and ecosystem health.</div>
<div class="bookmark-card-meta">
<img class="bookmark-card-icon" src="https://plumbphp.dev/favicon.svg" alt="" width="18" height="18" loading="lazy" decoding="async" />
<span class="bookmark-card-publisher">plumbphp.dev</span>
</div>
</div>
<div class="bookmark-card-thumbnail"><img src="https://plumbphp.dev/images/og-default.png?v=2" alt="" width="480" height="280" loading="lazy" decoding="async" /></div>
</a>
</figure>

## How the scoring works

The score is made up of three categories: Security (55%), Maintenance (30%) and Ecosystem (15%). Each has its own set of checks, and every check looks at something that can be measured, such as a config file or a release. Stars and download counts don't come into it.

What I like most is that nothing is hidden. Every check tells you what it looked at, why it matters and how to pass it. You don't have to guess why you've lost points.

## Where we started

Saloon itself was on 72, and most of the other packages weren't far off that. Ecosystem was already at 100 across the board, so nearly all of the lost points were in Security, with a few in Maintenance.

| Package | Before | After |
| --- | --- | --- |
| Saloon | 72 | 100 |
| Laravel Plugin | 73 | 100 |
| Cache Plugin | 75 | 100 |
| Pagination Plugin | 75 | 100 |
| Rate Limit Plugin | 75 | 100 |
| XML Wrangler | 75 | 100 |
| Barstool | 78 | 100 |
| Lawman | 94 | 100 |

The "after" scores are from 2 December, when I merged the last of the pull requests and tagged new releases. None of them touched the code you actually call. It was all configuration, which makes it a bit embarrassing that we hadn't done it sooner!

## Pinning GitHub Actions

This was the big one, and it affected every package apart from Lawman. Our workflows referenced actions by their tag, like most people's do:

```yaml
- uses: actions/checkout@v6
```

The problem is that a tag can be moved. If somebody compromises an action, they can point `v6` at malicious code and your next workflow run will happily execute it, with access to whatever secrets that workflow has. This isn't theoretical either, it's what happened with `tj-actions/changed-files` in March 2025.

The fix is to use the full commit SHA, which can't be moved:

```yaml
- uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6.1.0
```

It's not as nice to read, but the comment on the end tells you which version it is, and Dependabot can still update it for you.

## Dependabot, with a cooldown

Five of the packages had no Dependabot config at all. Saloon had it for Composer but not GitHub Actions, and Barstool had it the other way round. Now they all cover both.

We also added a cooldown to every one of them:

```yaml
version: 2
updates:
  - package-ecosystem: "composer"
    directory: "/"
    schedule:
      interval: "weekly"
    cooldown:
      default-days: 7

  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "weekly"
    cooldown:
      default-days: 7
```

This tells Dependabot to wait 7 days after a release before opening a pull request for it. If a dependency gets compromised, there's a good chance somebody will notice within that week, before we've been asked to merge it. I didn't know this option existed until Plumb pointed it out, and it was the only thing Lawman was missing.

## A security policy

Barstool and the Laravel Plugin didn't have a `SECURITY.md`, so I added one to each. It's a tiny file, but it tells people to report vulnerabilities privately rather than opening a public issue. Having been on the receiving end of a report this year, I can vouch for how much that matters.

## Leaner releases

When you install a package, you don't need its tests or its PHPStan config. You can keep those out of the release archive using `export-ignore` in `.gitattributes`, and Plumb checks that you have.

We thought we had this covered in Saloon, but it turns out we'd been ignoring a file that doesn't exist:

```diff
-phpstan.baseline.neon export-ignore
+phpstan-baseline.neon export-ignore
```

A dot instead of a hyphen, so the baseline had been slipping into our releases. It's harmless, but I doubt I'd have ever spotted it myself. The Cache Plugin and Rate Limit Plugin had a few stray files to exclude as well.

## Immutable releases and vendor pages

I liked Plumb enough that I made a couple of suggestions on X.

The first was to check for [immutable releases](https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/establish-provenance-and-integrity/prevent-release-changes). Composer uses Git tags to find the code for a version, and tags can normally be moved after the fact. With immutable releases turned on in GitHub, once a release is published, its tag and assets are locked. It's the same idea as pinning actions, but this time it's protecting the people who install *your* package.

The second was vendor pages, so you can see all of an organisation's packages in one place, rather than looking them up one by one. With eight packages to keep an eye on, that was a slightly selfish request.

Both are now on the site, which is great to see. The immutable releases check did come back to bite me though. Seven of our new releases are immutable, but XML Wrangler's isn't, so it has since dropped from 100 to 96. The setting only applies to future releases, so that one will be fixed the next time we tag a version. I can't really complain about failing a check I asked for!

## Keeping it there

That's a good reminder that 100 isn't something you get once and then forget about. New checks get added, and some of the existing ones depend on you staying on top of things. Plumb looks at how long your Dependabot pull requests have been open, for example, so switching Dependabot on and then ignoring it will cost you points.

I think that's fair. A score doesn't prove a package is secure, and Plumb doesn't claim to read your code looking for bugs. What it does do is catch the small things that are easy to miss, and most of them only take a few minutes to put right.

If you maintain a PHP package, go and [look it up on Plumb](https://plumbphp.dev). Pinning your actions and adding a Dependabot cooldown is a great place to start.
