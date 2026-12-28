import { router } from 'expo-router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { TaskRow } from '../../components/Rows';
import { Card, Columns, Empty, HeaderButton, Screen, Section, Seg, Segmented, T } from '../../components/ui';
import { Task } from '../../lib/data';
import { addDays, days, groupInOrder, weekRange } from '../../lib/dates';
import { useLayout } from '../../lib/layout';
import { useStore } from '../../lib/store';

type TypeKey = 'all' | 'creative' | 'internal';
type StateKey = 'open' | 'done';

const TYPE_HINT: Record<TypeKey, string | null> = {
  all: null,
  creative: 'Creative tasks show up for the writer they’re assigned to.',
  internal: 'Internal tasks stay with you.',
};

function dueGroup(due: string, today: string) {
  const n = days(today, due);
  if (n < 0) return 'Overdue';
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  const [, sunday] = weekRange(today);
  if (due <= sunday) return 'This week';
  if (due <= addDays(sunday, 7)) return 'Next week';
  return 'Later';
}

/** On desktop, what's due now goes in the left column and what's coming in the right. */
const SOON = ['Overdue', 'Today', 'Tomorrow'];

function Group({ label, items }: { label: string; items: Task[] }) {
  return (
    <Section small title={label} count={items.length} tone={label === 'Overdue' ? 'bad' : undefined}>
      <Card style={{ paddingVertical: 4 }}>
        {items.map((t, i) => (
          <TaskRow key={t.id} task={t} last={i === items.length - 1} />
        ))}
      </Card>
    </Section>
  );
}

export default function Tasks() {
  const { tasks, isManager, today } = useStore();
  const { desktop, split } = useLayout();
  const [type, setType] = useState<TypeKey>('all');
  const [state, setState] = useState<StateKey>('open');
  const byType = tasks.filter((t) => type === 'all' || t.type === type);
  const open = byType.filter((t) => !t.done).sort((a, b) => a.due.localeCompare(b.due));
  const done = byType.filter((t) => t.done).sort((a, b) => b.due.localeCompare(a.due));
  const groups = state === 'open' ? groupInOrder(open, (t) => dueGroup(t.due, today)) : done.length ? [{ label: 'Completed', items: done }] : [];
  const hint = isManager ? TYPE_HINT[type] : 'Tasks from your manager, and your own. Private tasks are only visible to you.';
  const soon = groups.filter((g) => SOON.includes(g.label));
  const later = groups.filter((g) => !SOON.includes(g.label));

  return (
    <Screen
      title="Tasks"
      right={<HeaderButton primary icon="add" label={desktop ? 'New task' : undefined} accessibilityLabel="New task" onPress={() => router.push('/new-task')} />}
    >
      <View style={{ gap: 12 }}>
        <View style={[{ gap: 12 }, desktop && { flexDirection: 'row', alignItems: 'center' }]}>
          <View style={desktop ? { width: 260 } : undefined}>
            <Segmented
              value={state}
              onChange={setState}
              options={[
                { key: 'open', label: 'Open', count: open.length },
                { key: 'done', label: 'Done', count: done.length },
              ]}
            />
          </View>
          {isManager && (
            <Seg
              bleed={!desktop}
              value={type}
              onChange={setType}
              options={[
                { key: 'all', label: 'All' },
                { key: 'creative', label: 'Creative' },
                { key: 'internal', label: 'Internal' },
              ]}
            />
          )}
        </View>
        {hint && <T mute size={13} style={{ paddingHorizontal: 4 }}>{hint}</T>}
      </View>
      {split && soon.length && later.length ? (
        <Columns ratio={1} left={soon.map((g) => <Group key={g.label} {...g} />)} right={later.map((g) => <Group key={g.label} {...g} />)} />
      ) : groups.length ? (
        groups.map((g) => <Group key={g.label} {...g} />)
      ) : (
        <Card>
          <Empty text={state === 'open' ? 'All done. Nice work.' : 'Nothing completed yet.'} />
        </Card>
      )}
    </Screen>
  );
}
