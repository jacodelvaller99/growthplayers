/** El buscador en el teléfono: una pantalla, un campo, cinco respuestas. */
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Buscador } from '@/components/Buscador';
import { palette, spacing } from '@/constants/theme';

export default function BuscarScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const volver = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/comando' as never));
  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[s.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled">
        <Pressable onPress={volver} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8} style={s.back}>
          <MaterialIcons name="arrow-back" size={22} color={palette.ivory} />
        </Pressable>
        <View style={s.inner}><Buscador autoFocus /></View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.black },
  content: { paddingHorizontal: spacing.lg },
  back: { width: 44, height: 44, marginLeft: -10, marginBottom: 8, alignItems: 'center', justifyContent: 'center' },
  inner: { width: '100%', maxWidth: 640, alignSelf: 'center' },
});
