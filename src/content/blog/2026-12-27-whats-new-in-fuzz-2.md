---
title: What's new in Fuzz 2
slug: whats-new-in-fuzz-2
date: 2026-12-27T00:00:00.000Z
tags:
  - development
  - pestphp
  - packages
feature_image: >-
  https://images.unsplash.com/photo-1626842412780-35ebb5f3dd31?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=2000&h=1125
feature_image_credit:
  name: Joshua Hoehne
  profile_url: https://unsplash.com/@joshua_hoehne?utm_source=jonathanpurvis&utm_medium=referral
  unsplash_url: https://unsplash.com/photos/black-and-gray-crt-tv-VQvU6gVET4Y?utm_source=jonathanpurvis&utm_medium=referral
excerpt: >-
  Fuzz 1.x wasn't tracking coverage inside the class methods I'd told everyone to fuzz. Here's why,
  how 2.0 fixes it, and what else is new, including a way to fuzz code that needs Laravel in 2.1.
---

<!-- Never use the — character (em dash). Prefer commas, colons, or a normal hyphen (-). -->
<!-- British English only. No American spellings or idioms (pep talk, gotten, summarize, favorite, color, reach out). -->

When I [announced Fuzz](/announcing-fuzz/) in August, I described it as coverage-guided fuzzing for [PestPHP](https://pestphp.com/): it watches which lines of your code each input runs, keeps the inputs that reach somewhere new, and mutates those further.

It turns out that if you wrote your tests the way I recommended, it wasn't doing that. It was mutating at random.

Fuzz 2.0 fixes that, along with a number of ways a run could pass, fail or hang when it shouldn't have. 2.1 followed a day later and lets you fuzz code that needs a booted framework. This post covers what was wrong, how it works now and what to expect when you upgrade.

## The coverage that wasn't there

Take this class. There's a bug in it, but you only reach it with a code that starts with `VIP-`:

```php
namespace App;

final class CouponCode
{
    public static function discount(string $code): int
    {
        if (($code[0] ?? '') !== 'V') {
            return 0;
        }

        if (($code[1] ?? '') !== 'I') {
            return 0;
        }

        if (($code[2] ?? '') !== 'P') {
            return 0;
        }

        if (($code[3] ?? '') !== '-') {
            return 0;
        }

        // VIP-0, or VIP- followed by anything that isn't a number
        return intdiv(100, (int) substr($code, 4));
    }
}
```

It's contrived, but it's a good test of a fuzzer. Guessing all four characters at once is very unlikely. With coverage, you only need to guess one at a time: an input starting with `V` reaches a new line, so it's kept, and the next guess builds on it.

I ran this against both versions, 20 times each, with a fresh library every time:

```php
use App\CouponCode;

use function Fuzz\fuzz;

test('coupon codes never crash', function (): void {
    fuzz(CouponCode::discount(...))
        ->seed(['SAVE-10'])
        ->runs(100000)
        ->maxLen(16)
        ->run();
});
```

| Version | Found the bug | Median runs to find it | Features |
| --- | --- | --- | --- |
| 1.1.1 | 0 out of 20 | - | 0 |
| 2.1.0 | 20 out of 20 | 37,932 | 11 |

"Features" is roughly how many different paths through your code the fuzzer has seen. On 1.1.1 it's zero, so it had nothing to go on. I also gave 1.1.1 three goes at 5 million runs each, and it still didn't find it.

### Why it happened

Each fuzz test runs in a separate PHP process, so a fatal error or an endless loop can't take your test suite down with it. That means the target has to be sent to the other process, and Fuzz uses [laravel/serializable-closure](https://github.com/laravel/serializable-closure) to do it.

That package serialises a closure by copying its source code, then rebuilding it from the copy at the other end. It does the same for `CouponCode::discount(...)`, because that's a closure too. So the worker was never running `CouponCode.php`. It was running a copy of one method, which had no file.

[nikic/php-fuzzer](https://github.com/nikic/PHP-Fuzzer), which does the actual fuzzing, tracks coverage by intercepting PHP files as they're loaded and adding its own instrumentation to them. With no file to load, there was nothing to intercept. If your method called other classes, those were still tracked, but the method you'd asked it to test wasn't.

### The fix

If the target is a static class method, Fuzz 2 doesn't serialise any code. It sends the names instead:

```php
return ['class' => $class->getName(), 'method' => $reflection->getName()];
```

The worker starts the instrumentation, then looks the method up by name. Composer autoloads the real file, php-fuzzer intercepts it, and coverage works.

It also means crash reports point at a real file and line. Before, you'd get a location like `laravel-serializable-closure://static function (string $s)...`, which isn't much help to anybody.

## Closures work inside tests

The most natural way to write a fuzz test is probably this:

```php
test('coupon codes never crash', function (): void {
    fuzz(function (string $input): void {
        expect(CouponCode::discount($input))->toBeLessThanOrEqual(100);
    })->run();
});
```

In 1.x, that failed with `Class "P\Tests\CouponTest" not found`. Pest generates a class for each test file at runtime, and closures written inside a test are scoped to it. That class doesn't exist in the worker, so rebuilding the closure failed. Fuzz 2 detaches the closure from the generated class before sending it.

Closures are still sent as a copy of their source, so the code inside them isn't tracked, but the classes they call are. Keep the closure small and leave the logic in a class.

## Passes you can trust

A fuzz test that passes without testing anything is worse than one that fails. There was an easy way to end up with one.

Fuzz ignores exceptions by default, because throwing one is usually the right way to reject bad input. The worker only loads Composer's autoloader, though, so if your code used a Laravel facade, every input threw `A facade root has not been set.` All of them were ignored, and the test went green.

Now, if every input throws the same exception, the test fails and tells you why:

```
Every input threw RuntimeException (A facade root has not been set.),
so the target may not have been tested.
```

If your code really should reject every input, pass that exception to `allow()`.

## Failures you can trust

1.x worked out whether there had been a crash by looking for crash files on disk, and for the word "CRASH" in the output. You can probably see where this is going:

- A crash file left over from an earlier run failed the next one, even if you'd fixed the bug.
- A target that printed "CRASH" was reported as one.
- Calling `Assert::fail()` in a target wasn't reported at all.

Fuzz 2 wraps your target and records what happens to each input as it runs, so it no longer has to guess. A few other things came out of that:

- **`exit()` and fatal errors** are reported as crashes, with the input that caused them. Before, you were told the worker hadn't returned a result, and that was it.
- **Deprecations** are ignored. php-fuzzer turns them into errors, so one deprecated call in a dependency could fail your test.
- **Tests no longer share directories.** Unless you passed a name to `run()`, they all used the same library and crash directories. They're now named after the test's file and name.

## Timeouts that always time out

`timeout()` relied on php-fuzzer, which uses the `pcntl` extension to interrupt your code by throwing an error. That leaves two gaps: Windows doesn't have `pcntl`, and code that catches `Throwable` in a loop can swallow the error and carry on. In either case, your test suite would hang forever.

The worker now writes each input to a file before running it, and the parent process keeps an eye on that file. If one input goes two seconds past the timeout, the parent stops the worker and reports the input like any other crash. The two seconds are there to give php-fuzzer the first chance, as it knows more about what went wrong.

## Better crash reports

Here's what a failure looks like now:

![Pest output for a failed fuzz test, showing the error, the file and line it came from, where the crash was saved, and a hex dump of the input](/images/posts/whats-new-in-fuzz-2/inline-01.png)

Stack traces leave out the fuzzer's own code, and warnings point at the line that caused them. Since 2.0.1, the code snippet Pest shows underneath is the line in your test that started the run, rather than a line from inside Fuzz.

## New in 2.1: bootstrap()

Failing when the framework isn't there is better than passing, but you still couldn't test that code without setting everything up inside the target. In 2.1, you can give the worker a file to load first:

```php
fuzz(Greeting::make(...))
    ->bootstrap('tests/fuzz-bootstrap.php')
    ->run();
```

For Laravel, this is all it needs:

```php
// tests/fuzz-bootstrap.php
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
```

The file is loaded once, before the first input, and doesn't count towards `timeout()`. As the app is only booted once, anything your code changes in it carries over to the next input, so bear that in mind if you're fuzzing something that keeps state.

It's loaded after the instrumentation starts, so your classes are still tracked, but before Fuzz sets up its error and timeout handling. Frameworks like to install their own error handlers, and Fuzz needs to have the last word.

## Upgrading

```bash
composer require jonpurvis/fuzz:^2.1 --dev
```

You'll need PHP 8.3+ and Pest 4 or 5. Most projects won't need to change any code, but some tests that used to pass might now fail:

- **A new crash** is probably a real bug. The fuzzer can now reach code it couldn't before.
- **"Every input threw..."** means the test may never have been testing anything. Try `bootstrap()`, or `allow()` if it's expected.
- **A timeout** on a machine without `pcntl` means the limit is now being enforced. Raise it if your code is just slow.

When you do get a crash, keep the input. Add it to a [dataset](https://pestphp.com/docs/datasets) or pass the file to `seed()`, so it's tried on every run from then on.

The breaking changes are all to internals, and they're listed in the [changelog](https://github.com/JonPurvis/fuzz/blob/main/CHANGELOG.md).
