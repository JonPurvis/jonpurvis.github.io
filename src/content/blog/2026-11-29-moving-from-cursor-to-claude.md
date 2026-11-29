---
title: Moving from Cursor to Claude
slug: moving-from-cursor-to-claude
date: 2026-11-29T18:00:00.000Z
tags:
  - ai
  - development
feature_image: >-
  https://images.unsplash.com/photo-1765211003392-7eeb5250d988?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&q=80&w=2000
feature_image_credit:
  name: Wesley Tingey
  profile_url: https://unsplash.com/@wesleyphotography?utm_source=jonathanpurvis&utm_medium=referral
  unsplash_url: https://unsplash.com/photos/close-up-of-a-cars-fuel-gauge-showing-empty-UlWMt5r1jeQ?utm_source=jonathanpurvis&utm_medium=referral
excerpt: >-
  I've spent the last couple of weeks using Claude instead of Cursor. The
  models are better, the limits make far more sense, and I haven't run out
  once. I can't see myself going back.
---

<!-- Never use the — character (em dash). Prefer commas, colons, or a normal hyphen (-). -->

For a long time Cursor was my AI tool of choice. I used it at work, I paid for my own licence on top, and I've written about it a few times on here. A couple of weeks ago I started using Claude instead, and I can already tell I'm not going back. This post is about why.

## Always running on empty

My biggest gripe with Cursor was how quickly I got through the usage. Cursor's allowance resets monthly, and I'd usually burn through the good stuff within the first week or so. After that, the powerful models were off the table and I'd have to drop down to Composer for the rest of the month.

What I didn't appreciate at first was how much that changed the way I worked. Knowing the allowance had to last a whole month, I got very conservative with it. Before asking for anything, I'd be weighing up whether it was worth spending the usage on, or whether I should just do it myself. That's not a fun way to use a tool that's meant to speed you up. It even shaped how we spent our time as a team: back in August we ran a hackathon at work [mainly to burn through leftover Cursor tokens before they reset](/from-prismphp-to-the-laravel-ai-sdk/).

I ended up buying a personal Cursor licence as well, so I'd have two allowances to work through. That kept me on the better models for a bit longer, but I still hit the limit on both accounts pretty quickly, usually within the first week or two. Paying twice and still running out felt like a pretty clear signal that Cursor wasn't the right fit for how I work.

## Being blown away

A few people on my team were given access to our work Claude account, and I was lucky enough to be one of them. I was immediately blown away by the quality of the models.

I've been using Opus 5.5 pretty much exclusively, and one of the first things I did with it was point it at a PR I'd had Grok 4.5 work on a couple of weeks earlier. The PR was around 1,500 lines. I asked Opus to scan through the code and just tidy it up. I was expecting maybe 100 to 200 lines to come out of it.

What I actually got back was a PR that was less than a third of the original size, and it fixed some bugs that Grok had introduced along the way. Same feature, a fraction of the code, and fewer bugs. That's less for me to review, less for my team to review, and less to maintain in the future.

That was the moment I was hooked. I've been a big fan of Grok, I even wrote about [how good it is at building games](/grok-is-amazing-at-building-games/), but after seeing that, there was no way I was going back to it for this kind of work.

## Limits that actually make sense

Then it got even better, because I realised Claude handles limits completely differently. Instead of one big monthly allowance, there are two limits:

- A 5 hour window, which resets
- A weekly limit, which also resets

This sounds like a small detail, but it changes everything. If you hit the 5 hour limit, you're back up and running in a few hours rather than a few weeks. And because the bigger limit is weekly, one heavy week doesn't wreck the rest of the month. Every week is a fresh start.

The honest truth, though, is I've not hit either of them yet. I've been absolutely hammering Claude all day, every day, and I'm struggling to max it out. The closest I've come is 90% of my weekly allowance, and that was in a week where I was throwing everything at it. I'm still on Opus 5.5, I haven't had to drop to a lesser model once, and I've stopped doing that mental maths before every request. I just use it.

## The output

Generous limits wouldn't mean much if the output wasn't any good, but it's fantastic. The thing I notice most is that it writes less code to do the same job. It doesn't pad things out, and when I ask it to look over something, it spots the problems rather than politely agreeing with me. That PR clean-up wasn't a one-off either, it's been like that for the last couple of weeks.

Put the two together and you get a tool I can lean on as much as I want, using the best model available, without worrying about whether I'll still have it next week. That's exactly what I wanted from Cursor and never quite got.

## Wrapping up

I was a fan of Cursor and Grok for the longest time, and they served me well. But a couple of weeks in, Claude has better models, limits that suit how I work, and I've not once had to ration it. I can't see myself ever returning.
