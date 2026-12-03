import { GetStarted } from '@/components/onboarding/GetStarted';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect } from 'react';
import { track } from '@/lib/analytics';

export default function WelcomeScreen() {
  useEffect(() => {
    track('welcome_viewed');
  }, []);

  const onNext = useCallback(() => {
    track('onboarding_started');
    router.replace('/onboarding');
  }, []);

  const onSignIn = useCallback(() => {
    router.replace('/sign-in');
  }, []);

  return (
    <>
      <GetStarted onNext={onNext} onSignIn={onSignIn} />
      <StatusBar style='light' />
    </>
  );
}
