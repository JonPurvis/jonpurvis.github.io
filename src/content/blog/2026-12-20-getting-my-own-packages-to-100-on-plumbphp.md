---
title: Getting my own packages to 100/100 on PlumbPHP
slug: getting-my-own-packages-to-100-on-plumbphp
date: 2026-12-20T18:00:00.000Z
tags:
  - development
  - packages
feature_image: >-
  https://images.unsplash.com/photo-1787422660734-f52c9ea768c7?crop=entropy&cs=tinysrgb&fit=crop&fm=jpg&q=80&w=2000&h=1125
feature_image_credit:
  name: PJ Wallace
  profile_url: https://unsplash.com/@pjdoesvideo?utm_source=jonathanpurvis&utm_medium=referral
  unsplash_url: https://unsplash.com/photos/construction-worker-holding-red-spirit-level-4qM4YbWe0JI?utm_source=jonathanpurvis&utm_medium=referral
excerpt: >-
  After sorting out SaloonPHP, it was only fair that I did my own packages too. All five are now on
  100, and along the way I found out I'd been tagging Squeaky releases that nobody was getting.
---

<!-- Never use the — character (em dash). Prefer commas, colons, or a normal hyphen (-). -->

Last week I wrote about [getting the SaloonPHP packages to 100/100 on PlumbPHP](/getting-saloonphp-to-100-on-plumbphp/). Having done all of that, I couldn't really leave my own packages as they were, so last Sunday evening I sat down and worked through those as well.

I expected it to be a quick repeat of the same fixes. It mostly was, but one of them turned up a mistake I'd made back in August and hadn't noticed.

## The scores

| Package | Before | After |
| --- | --- | --- |
| [Squeaky](https://github.com/JonPurvis/squeaky) | 81 | 100 |
| [Monzo PHP SDK](https://github.com/JonPurvis/monzo-php-sdk) | 85 | 100 |
| [Laravel Uninspire](https://github.com/JonPurvis/laravel-uninspire) | 86 | 100 |
| [Faker Stripe](https://github.com/JonPurvis/faker-stripe) | 89 | 100 |
| [Fuzz](https://github.com/JonPurvis/fuzz) | 91 | 100 |

These started from a better place than Saloon did, as most of them already had their GitHub Actions pinned. They'd all been slightly higher at the start of the month, too. Then Plumb began checking for immutable releases, which none of them had, and every score dropped. That was one of the checks I'd suggested, so I only had myself to blame!

## The usual fixes

I covered the reasoning behind these last week, so I'll keep it short:

- **Dependabot:** Faker Stripe, Laravel Uninspire and the Monzo SDK didn't have it set up, so I added it for both Composer and GitHub Actions.
- **Cooldowns:** all five now wait before suggesting a new release.
- **Pinned actions:** Squeaky was the only one still using tags.
- **Immutable releases:** I turned these on for each repository, then tagged a new version. The setting doesn't cover releases you've already published, so you need a new one to pass the check.

The Monzo SDK had also been shipping a `.php-cs-fixer.cache` file that I'd committed by accident. Whilst sorting that, I noticed my `.cursor` folder was in the download too. Plumb hadn't flagged it, but nobody installing a Monzo SDK needs my Cursor skills, so that's gone as well.

## A cooldown gotcha

For my own packages I wanted the cooldown to depend on the size of the update, so a major version waits longer than a patch. Dependabot supports that, so I added it to both sections of the config in Fuzz, merged it, and was promptly told the file was invalid:

```
The property '#/updates/0/cooldown/semver-major-days' is not supported
for the package ecosystem 'github-actions'.
```

It turns out you can only use those options with some ecosystems. Composer is one of them, but GitHub Actions only accepts `default-days`. This is what I ended up with, and it's now the same across all five:

```yaml
version: 2
updates:
  - package-ecosystem: "github-actions"
    directory: "/"
    schedule:
      interval: "weekly"
    cooldown:
      default-days: 7
    labels:
      - "dependencies"

  - package-ecosystem: "composer"
    directory: "/"
    schedule:
      interval: "weekly"
    cooldown:
      default-days: 7
      semver-major-days: 14
      semver-minor-days: 7
      semver-patch-days: 3
    labels:
      - "dependencies"
```

If you're copying this into your own package, bear in mind that Plumb wants a wait of at least 3 days.

## The Squeaky release nobody was getting

Squeaky was the last one on the list. I made the changes, turned on immutable releases, tagged v3.1.1 and went to bed. The next morning, Plumb was still failing it:

> The release for v3.3.0 is not immutable, so its tag can still be moved.

My first thought was that Plumb had got it wrong. The latest version was v3.1.1, I'd only just tagged it! I asked Claude to force another scan, and it pointed out that Plumb was right and I was the one who'd got it wrong.

Back in August I released Squeaky v3.0.0, except I'd typed the tag as `v3.3.0`. The release title said v3.0.0, so it looked fine at a glance. I then carried on from where I thought I was, with [v3.1.0 in October](/faker-stripe-v5-5-0-and-squeaky-v3-1-0/) and v3.1.1 that night.

Composer doesn't care what I meant, or which release came out last. It installs the highest version that matches your constraint, and 3.3.0 is higher than 3.1.0. So whether you had `^3.0` or `^3.3` in your `composer.json`, you'd have got v3.3.0. The French and Chinese locales and the German fix I'd blogged about weren't reaching anybody, unless they'd asked for that exact version. I even finished that post by telling people to run `composer update`. Sorry about that!

### Fixing it without making it worse

It's tempting to delete the bad tag and pretend it never happened, but people had v3.3.0 in their lock files, and deleting it could have broken their installs. Moving the tag to different code would be even worse, as that's exactly what immutable releases are there to prevent.

The answer was to go forwards instead. I released [v3.3.1](https://github.com/JonPurvis/squeaky/releases/tag/v3.3.1), which is the same code as v3.1.1. It's now the highest version, so everyone on v3 will get it the next time they update. I also added a note to the v3.3.0 release explaining what happened, and I'll carry on from 3.3 from now on.

If you use Squeaky, run this and check you're on v3.3.1:

```bash
composer update jonpurvis/squeaky
```

## Worth doing

Plumb doesn't have a check for "the maintainer can't type". It just looked at the same version Composer would, and that was enough to show me something had been wrong for four months. I'd never have gone looking for it.

That's what I've enjoyed about working through these. The score is a nice target, but the useful part is having something look over your packages with fresh eyes. All five are [now sat on 100](https://plumbphp.dev/packages/jonpurvis), and the challenge is keeping them there.
