// Pick your school district (or paste your portal link), then sign in on that district's portal.
import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { router, useLocalSearchParams } from 'expo-router';
import {
  customDistrict,
  findByBaseUrl,
  isAeriesHosted,
  normalizePortalUrl,
  searchDistricts,
  toDistrict,
  type DirectoryEntry,
} from '@/core/districts';
import type { District } from '@/core/types';
import { loadDistrict, saveDistrict } from '@/storage/district';
import { signOut } from '@/sync/refresh';
import { Button, Card, ListRow, SectionLabel, READABLE } from '@/components/ui';
import { useTheme } from '@/theme';

export default function ChooseSchoolScreen() {
  const t = useTheme();
  // Opened from the setup screen (next=back): go back to it after picking, instead of straight to sign-in.
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [query, setQuery] = useState('');
  const [link, setLink] = useState('');
  const results = useMemo(() => searchDistricts(query, 40), [query]);
  const linkBase = normalizePortalUrl(link);
  const linkMatch = linkBase ? findByBaseUrl(linkBase) : undefined;

  async function choose(d: District) {
    // A different portal means a different account: forget the old sign-in and grades first,
    // so the saved password is never sent to the new portal.
    const current = await loadDistrict();
    if (current && current.baseUrl !== normalizePortalUrl(d.baseUrl)) await signOut();
    await saveDistrict(d);
    if (next === 'back' && router.canGoBack()) router.back();
    else router.replace('/sign-in');
  }

  const footer = (
    <View style={{ paddingTop: 8 }}>
      <SectionLabel>Can't find your school?</SectionLabel>
      <Card>
        <View style={styles.block}>
          <Text style={[styles.help, { color: t.muted }]}>
            Open your school's Aeries portal in a browser and copy the link from the address bar. It usually looks like
            yourdistrict.aeries.net/student.
          </Text>
          <TextInput
            value={link}
            onChangeText={setLink}
            placeholder="Paste your portal link"
            placeholderTextColor={t.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={[styles.input, { color: t.text, backgroundColor: t.elevated, borderColor: t.border }]}
          />
          {link.trim() !== '' && !linkBase && (
            <Text style={[styles.help, { color: t.bad }]}>That doesn't look like a secure (https) portal link.</Text>
          )}
          {linkBase && (
            <Text style={[styles.help, { color: t.muted }]}>
              {linkMatch ? `This is ${linkMatch.name}.` : `You'll sign in at ${new URL(linkBase).host}.`}
              {!linkMatch && !isAeriesHosted(linkBase) ? ' Only use a link your school gave you.' : ''}
            </Text>
          )}
          <Button
            title="Use this portal"
            disabled={!linkBase}
            onPress={() => linkBase && void choose(linkMatch ? toDistrict(linkMatch) : customDistrict(linkBase))}
            style={{ marginTop: 10 }}
          />
        </View>
      </Card>
    </View>
  );

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={styles.searchWrap}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search your district or city"
          placeholderTextColor={t.muted}
          autoFocus
          autoCorrect={false}
          clearButtonMode="while-editing"
          accessibilityLabel="Search school districts"
          style={[styles.input, { color: t.text, backgroundColor: t.card, borderColor: t.border }]}
        />
      </View>
      <FlatList
        data={results}
        keyExtractor={(e) => e.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[READABLE, { paddingBottom: 48 }]}
        ListHeaderComponent={
          query.trim() && results.length === 0 ? (
            <Text style={[styles.help, { color: t.muted, marginHorizontal: 20 }]}>No districts match "{query.trim()}".</Text>
          ) : !query.trim() ? (
            <Text style={[styles.help, { color: t.muted, marginHorizontal: 20 }]}>
              Type your district's name, its initials (like FJUHSD) or your city.
            </Text>
          ) : undefined
        }
        renderItem={({ item }: { item: DirectoryEntry }) => (
          <Card style={styles.rowCard}>
            <ListRow
              title={item.name}
              subtitle={[item.county ? `${item.county} County` : null, item.state].filter(Boolean).join(', ')}
              chevron
              last
              onPress={() => void choose(toDistrict(item))}
            />
          </Card>
        )}
        ListFooterComponent={footer}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  searchWrap: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  input: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16 },
  block: { padding: 14, gap: 8 },
  help: { fontSize: 13, lineHeight: 18 },
  rowCard: { marginBottom: 6 },
});
