import { authClient } from '@/lib/auth-client';
import { Feather } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { track } from '@/lib/analytics';
import {
  ActivityIndicator,
  Image,
  Linking,
  Platform,
  Pressable,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { currentLanguage, t } from '@/lib/i18n';
import { Trans } from 'react-i18next';

export default function SignInScreen() {
  useEffect(() => {
    track('sign_in_viewed');
  }, []);
  const insets = useSafeAreaInsets();
  const [isLoading, setIsLoading] = useState(false);
  const [isAppleLoading, setIsAppleLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setIsLoading(true);
    try {
      await authClient.signIn.social({
        provider: 'google',
        callbackURL: '/',
      });
    } catch (e: unknown) {
      console.error('[SignIn] Google error:', e);
      setError(t('signin.googleFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleAppleSignIn = async () => {
    setError('');
    setIsAppleLoading(true);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) throw new Error('No identity token');
      await authClient.signIn.social({
        provider: 'apple',
        idToken: { token: credential.identityToken },
      } as any);
    } catch (e: any) {
      if (e?.code === 'ERR_REQUEST_CANCELED') return; // user dismissed
      console.error('[SignIn] Apple error:', e);
      setError(t('signin.appleFailed'));
    } finally {
      setIsAppleLoading(false);
    }
  };

  return (
    <View
      className='flex-1 bg-black justify-between px-8'
      style={{ paddingBottom: insets.bottom + 40 }}
    >
      {/* Top: Branding */}
      <View className='items-center mt-20'>
        <Image
          source={require('@/assets/images/white-icon.png')}
          style={{ width: 80, height: 80, marginBottom: 24, borderRadius: 20 }}
          resizeMode='contain'
        />
        <Text className='text-white text-[32px] font-bold tracking-tight'>
          Spendler
        </Text>
        <Text className='text-neutral-500 text-[16px] mt-2 text-center leading-6'>
          {t('signin.tagline')}
        </Text>
      </View>

      {/* Bottom: Google Sign In */}
      <View className='gap-4'>
        {error ? (
          <View className='bg-red-500/10 rounded-xl px-4 py-3'>
            <Text className='text-red-400 text-[13px] text-center'>
              {error}
            </Text>
          </View>
        ) : null}

        <Pressable
          onPress={handleGoogleSignIn}
          disabled={isLoading || isAppleLoading}
          className='bg-white rounded-2xl py-4 flex-row items-center justify-center gap-3'
          style={({ pressed }) => ({
            opacity: pressed || isLoading || isAppleLoading ? 0.6 : 1,
          })}
        >
          {isLoading ? (
            <ActivityIndicator size='small' color='#000' />
          ) : (
            <Feather name='chrome' size={20} color='#000' />
          )}
          <Text className='text-black text-[16px] font-semibold'>
            {isLoading ? t('signin.pleaseWait') : t('signin.continueGoogle')}
          </Text>
        </Pressable>

        {Platform.OS === 'ios' && (
          <AppleAuthentication.AppleAuthenticationButton
            buttonType={
              AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
            }
            buttonStyle={
              AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
            }
            cornerRadius={16}
            style={{ height: 52 }}
            onPress={handleAppleSignIn}
          />
        )}

        <Text className='text-neutral-600 text-[12px] text-center leading-5'>
          <Trans
            i18nKey='signin.legal'
            components={{
              terms: (
                <Text
                  className='text-neutral-400 underline'
                  onPress={() => Linking.openURL('https://spendler.app/terms')}
                />
              ),
              privacy: (
                <Text
                  className='text-neutral-400 underline'
                  onPress={() =>
                    Linking.openURL(
                      currentLanguage() === 'en'
                        ? 'https://spendler.app/privacy'
                        : `https://spendler.app/${currentLanguage()}/privacy`
                    )
                  }
                />
              ),
            }}
          />
        </Text>
      </View>
    </View>
  );
}
