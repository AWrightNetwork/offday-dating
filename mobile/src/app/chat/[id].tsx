// Chat: the same `messages` table, live channel and read-marking as the website. Members can only insert
// match_id and body (the database fills sender_id), so the app can't send as anyone else.
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { supabase } from '../../lib/supabase';
import Press from '../../components/Press';
import { useSession } from '../../lib/session';

type Msg = { id: number; sender_id: string; body: string; created_at: string };
const PAGE = 50;

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const me = session?.user.id;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const list = useRef<FlatList<Msg>>(null);

  useEffect(() => {
    if (!id) return;
    supabase.from('messages').select('id, sender_id, body, created_at').eq('match_id', id)
      .order('id', { ascending: false }).limit(PAGE)
      .then(({ data }) => setMsgs(((data ?? []) as Msg[]).reverse()));
    supabase.rpc('mark_match_read', { target_match: id });
    const ch = supabase.channel('chat-' + id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${id}` }, (p) => {
        const m = p.new as Msg;
        setMsgs((all) => (all.some((x) => x.id === m.id) ? all : [...all, m]));
        supabase.rpc('mark_match_read', { target_match: id });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);

  async function send() {
    const body = text.trim();
    if (!body || !id) return;
    setText(''); setError(null);
    const { data, error: e } = await supabase.from('messages').insert({ match_id: id, body }).select('id, sender_id, body, created_at').single();
    if (e) { setText(body); setError(e.message.includes('content') ? 'That message can’t be sent. Check it for contact details or language that breaks the rules.' : 'Not sent. Try again.'); return; }
    setMsgs((all) => (all.some((x) => x.id === (data as Msg).id) ? all : [...all, data as Msg]));
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <FlatList
      contentInsetAdjustmentBehavior="automatic"
        ref={list}
        data={msgs}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={s.list}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        renderItem={({ item }) => (
          <View style={[s.bubble, item.sender_id === me ? s.mine : s.theirs]}>
            <Text style={item.sender_id === me ? s.mineText : s.theirsText}>{item.body}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={s.empty}>Say hello. You already know when you’re both free.</Text>}
      />
      {error && <Text style={s.error}>{error}</Text>}
      <View style={s.composer}>
        <TextInput style={s.input} value={text} onChangeText={setText} placeholder="Message" multiline maxLength={2000} accessibilityLabel="Message" />
        <Press accessibilityRole="button" style={[s.send, !text.trim() && { opacity: 0.4 }]} disabled={!text.trim()} onPress={send} accessibilityLabel="Send">
          <Text style={s.sendText}>Send</Text>
        </Press>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  list: { padding: 16, gap: 8 },
  bubble: { maxWidth: '78%', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 16 },
  mine: { alignSelf: 'flex-end', backgroundColor: '#2944e6', borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e6e8f0', borderBottomLeftRadius: 4 },
  mineText: { color: '#ffffff', fontSize: 15 },
  theirsText: { color: '#1b1b1f', fontSize: 15 },
  empty: { textAlign: 'center', color: '#5f6170', marginTop: 32 },
  error: { color: '#9a3412', paddingHorizontal: 16 },
  composer: { flexDirection: 'row', gap: 8, padding: 10, paddingBottom: 28, borderTopWidth: 1, borderTopColor: '#e6e8f0', backgroundColor: '#ffffff' },
  input: { flex: 1, minHeight: 44, maxHeight: 120, borderRadius: 22, backgroundColor: '#f4f5f9', paddingHorizontal: 16, paddingTop: 12, fontSize: 15 },
  send: { height: 44, paddingHorizontal: 16, borderRadius: 22, backgroundColor: '#2944e6', justifyContent: 'center' },
  sendText: { color: '#ffffff', fontWeight: '700' },
});
