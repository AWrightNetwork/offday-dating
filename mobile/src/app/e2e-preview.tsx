// TEST BUILDS ONLY (EXPO_PUBLIC_E2E_PREVIEW=1, set by ios-sheet-se.yml): the Like with a note reply sheet with sample
// text, so a simulator with no backend can check it on a small iPhone (Aubrey, 1 Jan: test the reply sheet on small
// iPhones, not just Android). In every other build this screen only sends you back to the start; nothing here sends.
import { Redirect } from 'expo-router';
import { View } from 'react-native';
import NoteSheet from '../components/NoteSheet';
import { C } from '../lib/motionTokens';
import { e2ePreview } from '../lib/e2ePreview';

const SAMPLE_BIO = 'Coffee somewhere with a view, a long walk with no plan, and tacos from the place the locals swear by.';
const SAMPLE_DAY = [{ date: '2027-02-13', city: 'Denver' }];

export default function E2EPreview() {
  if (!e2ePreview()) return <Redirect href="/" />;
  return (
    <View style={{ flex: 1, backgroundColor: C.page }}>
      <NoteSheet open onClose={() => {}} targetId="00000000-0000-4000-8000-000000000000" name="Eli" bio={SAMPLE_BIO}
        shared={SAMPLE_DAY} onSent={() => {}} />
    </View>
  );
}
