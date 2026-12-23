// What a screen reader is told about a button (audit D2, 23 Dec). The shared Press component used to replace the
// state it was given with only { disabled, busy }, so VoiceOver and TalkBack never heard "selected" or "checked" on
// option chips (plan day, time, activity, Crossroads filters, Edit/Preview). Keep what the caller sets; add ours.
// No runtime imports, so the unit tests can load it.
export type A11yState = { disabled?: boolean; selected?: boolean; checked?: boolean | 'mixed'; busy?: boolean; expanded?: boolean };

export function pressA11yState(given: A11yState | undefined, disabled: boolean | null | undefined, busy: boolean | undefined): A11yState {
  return { ...given, disabled: !!disabled || !!given?.disabled, busy: !!busy || !!given?.busy };
}
