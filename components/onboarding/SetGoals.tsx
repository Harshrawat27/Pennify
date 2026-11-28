import type { FeatherIcon } from '@/lib/models/types';
import { useOnboardingStore } from '@/lib/stores/useOnboardingStore';
import { formatCurrency, getCurrencySymbol, parseAmount } from '@/lib/utils/currency';
import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { t } from '@/lib/i18n';

const GOAL_ICONS: { icon: FeatherIcon; label: string }[] = [
  { icon: 'shield', label: 'Emergency' },
  { icon: 'monitor', label: 'Tech' },
  { icon: 'map', label: 'Travel' },
  { icon: 'home', label: 'Home' },
  { icon: 'heart', label: 'Health' },
  { icon: 'book', label: 'Education' },
  { icon: 'gift', label: 'Gift' },
  { icon: 'target', label: 'Other' },
];

const GOAL_COLORS = [
  '#000000',
  '#525252',
  '#A3A3A3',
  '#059669',
  '#2563EB',
  '#DC2626',
];

interface SetGoalsProps {
  onNext: () => void;
  onBack: () => void;
}

export function SetGoals({ onNext, onBack }: SetGoalsProps) {
  const goals = useOnboardingStore((s) => s.goals);
  const setGoals = useOnboardingStore((s) => s.setGoals);
  const currency = useOnboardingStore((s) => s.currency);
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newIcon, setNewIcon] = useState<FeatherIcon>('target');
  const [newColor, setNewColor] = useState('#000000');

  const addGoal = () => {
    if (!newName.trim() || !newTarget.trim()) return;
    setGoals([
      ...goals,
      {
        name: newName.trim(),
        icon: newIcon,
        target: newTarget.trim(),
        color: newColor,
      },
    ]);
    closeForm();
  };

  const closeForm = () => {
    setNewName('');
    setNewTarget('');
    setNewIcon('target');
    setNewColor('#000000');
    setShowAdd(false);
  };

  const removeGoal = (index: number) => {
    setGoals(goals.filter((_, i) => i !== index));
  };

  return (
    <View className='flex-1'>
      <ScrollView
        className='flex-1'
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps='handled'
      >
        {/* Header */}
        <View className='px-6 pt-2 pb-4'>
          <Pressable
            onPress={onBack}
            className='w-10 h-10 rounded-full bg-white items-center justify-center mb-4'
          >
            <Feather name='arrow-left' size={20} color='#000' />
          </Pressable>
          <Text className='text-[28px] font-bold text-black'>
            {t('onb.goalsTitle')}
          </Text>
          <Text className='text-neutral-400 text-[15px] mt-2'>
            {t('onb.goalsBody')}
          </Text>
        </View>

        {/* Goals list */}
        <View className='mx-6 gap-3'>
          {goals.map((g, i) => (
            <View
              key={i}
              className='bg-white rounded-2xl p-4 flex-row items-center'
            >
              <View
                className='w-11 h-11 rounded-xl items-center justify-center'
                style={{ backgroundColor: g.color + '20' }}
              >
                <Feather name={g.icon} size={18} color={g.color} />
              </View>
              <View className='flex-1 ml-3'>
                <Text className='text-[15px] font-semibold text-black'>
                  {g.name}
                </Text>
                <Text className='text-[12px] text-neutral-400 mt-0.5'>
                  {t('onb.target', { amount: formatCurrency(parseAmount(String(g.target)), currency) })}
                </Text>
              </View>
              <Pressable onPress={() => removeGoal(i)} className='p-2'>
                <Feather name='x' size={16} color='#A3A3A3' />
              </Pressable>
            </View>
          ))}
        </View>

        {/* Add button */}
        <Pressable
          onPress={() => setShowAdd(true)}
          className='mx-6 mt-3 bg-white rounded-2xl p-4 flex-row items-center justify-center gap-2'
        >
          <Feather name='plus' size={18} color='#A3A3A3' />
          <Text className='text-[14px] font-medium text-neutral-400'>
            {t('goal.addGoal')}
          </Text>
        </Pressable>

        <View className='h-32' />
      </ScrollView>

      {/* Continue */}
      <View className='px-6 pb-10 pt-4 bg-neutral-50'>
        <Pressable
          onPress={onNext}
          className='py-4 rounded-2xl items-center bg-black'
          style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
        >
          <Text className='text-white font-bold text-[16px]'>
            {goals.length > 0 ? t('onb.continueGoals', { count: goals.length }) : t('common.continue')}
          </Text>
        </Pressable>
      </View>

      {/* Add Goal Modal */}
      <Modal
        visible={showAdd}
        animationType='slide'
        presentationStyle='pageSheet'
        onRequestClose={closeForm}
      >
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={30}
        >
          <View className='flex-1 bg-neutral-50'>
            {/* Handle + header */}
            <View className='items-center pt-3 pb-1'>
              <View className='w-10 h-1 rounded-full bg-neutral-300' />
            </View>
            <View className='flex-row items-center justify-between px-6 py-4'>
              <Text className='text-[20px] font-bold text-black'>{t('goal.addGoal')}</Text>
              <Pressable
                onPress={closeForm}
                className='w-9 h-9 rounded-full bg-white items-center justify-center'
              >
                <Feather name='x' size={18} color='#000' />
              </Pressable>
            </View>

            <ScrollView
              className='flex-1 px-6'
              keyboardShouldPersistTaps='handled'
              showsVerticalScrollIndicator={false}
            >
              {/* Goal name */}
              <Text className='text-[11px] font-semibold text-neutral-400 uppercase tracking-wider mb-3'>
                {t('goal.goalName')}
              </Text>
              <View className='bg-white rounded-xl px-4 py-3 mb-5'>
                <TextInput
                  value={newName}
                  onChangeText={setNewName}
                  placeholder={t('goal.namePlaceholder')}
                  placeholderTextColor='#D4D4D4'
                  className='text-[16px] text-black'
                  autoFocus
                />
              </View>

              {/* Target amount */}
              <Text className='text-[11px] font-semibold text-neutral-400 uppercase tracking-wider mb-3'>
                {t('goal.targetAmount')}
              </Text>
              <View className='flex-row items-center bg-white rounded-xl px-4 py-3 mb-5 gap-1'>
                <Text className='text-[20px] font-bold text-black'>
                  {getCurrencySymbol(currency)}
                </Text>
                <TextInput
                  value={newTarget}
                  onChangeText={setNewTarget}
                  placeholder='0'
                  placeholderTextColor='#D4D4D4'
                  keyboardType='decimal-pad'
                  className='flex-1 text-[20px] font-bold text-black'
                />
              </View>

              {/* Icon picker */}
              <Text className='text-[11px] font-semibold text-neutral-400 uppercase tracking-wider mb-3'>
                {t('goal.icon')}
              </Text>
              <View className='flex-row flex-wrap gap-3 mb-5'>
                {GOAL_ICONS.map((item) => (
                  <Pressable
                    key={item.icon}
                    onPress={() => setNewIcon(item.icon)}
                    className={`w-12 h-12 rounded-xl items-center justify-center ${
                      newIcon === item.icon ? 'bg-black' : 'bg-white'
                    }`}
                  >
                    <Feather
                      name={item.icon}
                      size={20}
                      color={newIcon === item.icon ? '#fff' : '#000'}
                    />
                  </Pressable>
                ))}
              </View>

              {/* Color picker */}
              <Text className='text-[11px] font-semibold text-neutral-400 uppercase tracking-wider mb-3'>
                {t('goal.color')}
              </Text>
              <View className='flex-row gap-3 mb-6'>
                {GOAL_COLORS.map((color) => (
                  <Pressable
                    key={color}
                    onPress={() => setNewColor(color)}
                    className={`w-10 h-10 rounded-full items-center justify-center ${
                      newColor === color ? 'border-2 border-neutral-300' : ''
                    }`}
                    style={{ backgroundColor: color }}
                  >
                    {newColor === color && (
                      <Feather name='check' size={16} color='#fff' />
                    )}
                  </Pressable>
                ))}
              </View>
            </ScrollView>

            {/* Actions */}
            <View className='px-6 pb-10 pt-3 flex-row gap-3'>
              <Pressable
                onPress={closeForm}
                className='flex-1 py-3.5 rounded-2xl items-center bg-neutral-200'
              >
                <Text className='text-neutral-600 font-semibold text-[15px]'>
                  {t('common.cancel')}
                </Text>
              </Pressable>
              <Pressable
                onPress={addGoal}
                disabled={!newName.trim() || !newTarget.trim()}
                className={`flex-1 py-3.5 rounded-2xl items-center ${
                  newName.trim() && newTarget.trim()
                    ? 'bg-black'
                    : 'bg-neutral-300'
                }`}
              >
                <Text className='text-[15px] font-bold text-white'>{t('common.add')}</Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
