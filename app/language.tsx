import {
  LANGUAGE_NAMES,
  SUPPORTED_LANGUAGES,
  getLanguageSetting,
  setLanguageSetting,
  t,
  type LanguageSetting,
} from '@/lib/i18n';
import { relocalizeScheduledNotifications } from '@/lib/utils/notifications';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

type Option = LanguageSetting | 'pseudo';

export default function LanguageScreen() {
  const [current, setCurrent] = useState<Option | null>(null);

  useEffect(() => {
    getLanguageSetting().then(setCurrent);
  }, []);

  const options: { value: Option; label: string; sub?: string }[] = [
    { value: 'system', label: t('language.system'), sub: t('language.systemHint') },
    ...SUPPORTED_LANGUAGES.map((l) => ({ value: l as Option, label: LANGUAGE_NAMES[l] })),
    // Developer builds only: stretched, accented text to spot cut-off or
    // untranslated labels. Never shown in the App Store build.
    ...(__DEV__ ? [{ value: 'pseudo' as Option, label: 'Pseudo-locale (dev)', sub: '[Ŝþéñðļéŕ~~~]' }] : []),
  ];

  async function choose(value: Option) {
    if (value === current) {
      router.back();
      return;
    }
    setCurrent(value);
    router.back();
    // The root layout remounts the screens when the language changes.
    await setLanguageSetting(value);
    void relocalizeScheduledNotifications();
  }

  return (
    <View className='flex-1 bg-neutral-50'>
      <View className='px-6 pt-5 pb-3 flex-row items-center justify-between'>
        <Text className='text-[18px] font-bold text-black'>{t('settings.language')}</Text>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Feather name='x' size={20} color='#000' />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 40 }}>
        <View className='bg-white rounded-2xl px-4'>
          {options.map((o, i) => (
            <Pressable
              key={o.value}
              onPress={() => choose(o.value)}
              className={`flex-row items-center py-4 ${i < options.length - 1 ? 'border-b border-neutral-100' : ''}`}
            >
              <View className='flex-1'>
                <Text className='text-[15px] font-medium text-black'>{o.label}</Text>
                {o.sub ? <Text className='text-[12px] text-neutral-400 mt-0.5'>{o.sub}</Text> : null}
              </View>
              {current === o.value && <Feather name='check' size={18} color='#000' />}
            </Pressable>
          ))}
        </View>
        <Text className='text-[12px] text-neutral-400 mt-3 px-1 leading-5'>
          {t('language.footer')}
        </Text>
      </ScrollView>
    </View>
  );
}
