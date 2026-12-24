import { socialProviders } from '../src/features/auth/firebaseAuth';

describe('social providers', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    jest.resetModules();
  });

  it('has none, since nothing obtains a token yet', () => {
    expect(socialProviders).toEqual([]);
  });

  it('is not switched on by Firebase keys alone', () => {
    process.env['EXPO_PUBLIC_FIREBASE_API_KEY'] = 'chave-ficticia';
    process.env['EXPO_PUBLIC_FIREBASE_PROJECT_ID'] = 'projeto-ficticio';
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    expect(require('../src/features/auth/firebaseAuth').socialProviders).toEqual([]);
  });
});
