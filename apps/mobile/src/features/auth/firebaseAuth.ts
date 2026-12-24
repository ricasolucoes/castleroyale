/**
 * The Google and Apple sign-ins this build can really complete.
 *
 * `/auth/social` only accepts an identity token issued by the provider, so an
 * entry has to bring the function that obtains one. Firebase keys in the
 * environment are not enough. None is wired yet (DEBT-008), and the login
 * screen shows a button per entry.
 */
export type SocialProvider = {
  name: 'google' | 'apple';
  getIdentityToken: () => Promise<string>;
};

export const socialProviders: readonly SocialProvider[] = [];
