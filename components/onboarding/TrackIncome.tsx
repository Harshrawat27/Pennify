import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useOnboardingStore } from '@/lib/stores/useOnboardingStore';
import { t } from '@/lib/i18n';

interface TrackIncomeProps {
  onNext: () => void;
  onBack: () => void;
}

export function TrackIncome({ onNext, onBack }: TrackIncomeProps) {
  const trackIncome = useOnboardingStore((s) => s.trackIncome);
  const setTrackIncome = useOnboardingStore((s) => s.setTrackIncome);

  const handleSelect = (value: boolean) => {
    setTrackIncome(value);
  };

  return (
    <View className="flex-1 justify-between">
      <View>
        {/* Header */}
        <View className="px-6 pt-2 pb-4">
          <Pressable onPress={onBack} className="w-10 h-10 rounded-full bg-white items-center justify-center mb-4">
            <Feather name="arrow-left" size={20} color="#000" />
          </Pressable>
          <Text className="text-[28px] font-bold text-black">
            {t('onb.incomeTitle')}
          </Text>
          <Text className="text-neutral-400 text-[15px] mt-2">
            {t('onb.incomeBody')}
          </Text>
        </View>

        {/* Options */}
        <View className="mx-6 mt-6 gap-3">
          <Pressable
            onPress={() => handleSelect(true)}
            className={`bg-white rounded-2xl p-5 flex-row items-center border-2 ${
              trackIncome ? 'border-black' : 'border-transparent'
            }`}
          >
            <View className={`w-12 h-12 rounded-2xl items-center justify-center ${
              trackIncome ? 'bg-black' : 'bg-neutral-100'
            }`}>
              <Feather name="trending-up" size={22} color={trackIncome ? '#fff' : '#000'} />
            </View>
            <View className="flex-1 ml-4">
              <Text className="text-[16px] font-semibold text-black">
                {t('onb.incomeYes')}
              </Text>
              <Text className="text-[13px] text-neutral-400 mt-1">
                {t('onb.incomeYesBody')}
              </Text>
            </View>
            {trackIncome && <Feather name="check-circle" size={22} color="#000" />}
          </Pressable>

          <Pressable
            onPress={() => handleSelect(false)}
            className={`bg-white rounded-2xl p-5 flex-row items-center border-2 ${
              !trackIncome ? 'border-black' : 'border-transparent'
            }`}
          >
            <View className={`w-12 h-12 rounded-2xl items-center justify-center ${
              !trackIncome ? 'bg-black' : 'bg-neutral-100'
            }`}>
              <Feather name="arrow-down-right" size={22} color={!trackIncome ? '#fff' : '#000'} />
            </View>
            <View className="flex-1 ml-4">
              <Text className="text-[16px] font-semibold text-black">
                {t('onb.incomeNo')}
              </Text>
              <Text className="text-[13px] text-neutral-400 mt-1">
                {t('onb.incomeNoBody')}
              </Text>
            </View>
            {!trackIncome && <Feather name="check-circle" size={22} color="#000" />}
          </Pressable>
        </View>
      </View>

      {/* Continue */}
      <View className="px-6 pb-10 pt-4">
        <Pressable
          onPress={onNext}
          className="py-4 rounded-2xl items-center bg-black"
          style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
        >
          <Text className="text-white font-bold text-[16px]">{t('common.continue')}</Text>
        </Pressable>
      </View>
    </View>
  );
}
