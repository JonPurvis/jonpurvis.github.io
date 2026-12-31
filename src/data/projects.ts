export interface Project {
  name: string;
  emoji: string;
  color: string;
  /** Packagist names for this project, including any it used to be published under. Downloads are summed. */
  packagist?: string[];
  summary: string;
  href: string;
  url: string;
  abandoned?: boolean;
}

export const PROJECTS: Project[] = [
  {
    name: 'Fuzz',
    emoji: '👾',
    color: '#ede9fe',
    packagist: ['jonpurvis/fuzz'],
    summary:
      'A PestPHP plugin for coverage-guided fuzz testing, so hostile-input tests can live alongside your normal app suite.',
    href: 'https://github.com/JonPurvis/fuzz',
    url: 'github.com/JonPurvis/fuzz',
  },
  {
    name: 'Pest Plugin Profanity',
    emoji: '🤬',
    color: '#fee2e2',
    packagist: ['pestphp/pest-plugin-profanity', 'jonpurvis/profanify'],
    summary:
      'I created this as a third-party Pest plugin to catch profanity in your applications. Nuno wanted to bring it into the official Pest ecosystem starting with Pest v4.',
    href: 'https://github.com/pestphp/pest-plugin-profanity',
    url: 'github.com/pestphp/pest-plugin-profanity',
  },
  {
    name: 'Faker Stripe',
    emoji: '🤡',
    color: '#fce7f3',
    packagist: ['jonpurvis/faker-stripe'],
    summary:
      'A FakerPHP provider that generates fake but structurally correct IDs for Stripe API resources.',
    href: 'https://github.com/JonPurvis/faker-stripe',
    url: 'github.com/JonPurvis/faker-stripe',
  },
  {
    name: 'Squeaky',
    emoji: '✨',
    color: '#fef9c3',
    packagist: ['jonpurvis/squeaky'],
    summary: 'A Laravel validation rule to help catch profanity in form input and user content.',
    href: 'https://github.com/JonPurvis/squeaky',
    url: 'github.com/JonPurvis/squeaky',
  },
  {
    name: 'Lawman',
    emoji: '🤠',
    color: '#ffedd5',
    packagist: ['saloonphp/lawman', 'jonpurvis/lawman'],
    summary:
      'A PestPHP plugin for architecture testing SaloonPHP integrations, bringing Pest-style expectations to Saloon.',
    href: 'https://github.com/saloonphp/lawman',
    url: 'github.com/saloonphp/lawman',
  },
  {
    name: 'Laravel Uninspire',
    emoji: '😕',
    color: '#e0e7ff',
    packagist: ['jonpurvis/laravel-uninspire'],
    summary:
      'The opposite of the Laravel Artisan inspire command. It generates a humorous, un-inspirational quote.',
    href: 'https://github.com/JonPurvis/laravel-uninspire',
    url: 'github.com/JonPurvis/laravel-uninspire',
  },
  {
    name: 'Monzo PHP SDK',
    emoji: '💰',
    color: '#cffafe',
    packagist: ['jonpurvis/monzo-php-sdk'],
    summary: 'A framework-agnostic PHP SDK for the Monzo Developer API, built with Saloon.',
    href: 'https://github.com/JonPurvis/monzo-php-sdk',
    url: 'github.com/JonPurvis/monzo-php-sdk',
  },
  {
    name: 'Radial',
    emoji: '🍩',
    color: '#dcfce7',
    packagist: ['jonpurvis/radial'],
    summary:
      'A companion for Flux UI, adding donut and pie charts styled to match Flux look and feel.',
    href: 'https://github.com/JonPurvis/radial',
    url: 'github.com/JonPurvis/radial',
    abandoned: true,
  },
];
