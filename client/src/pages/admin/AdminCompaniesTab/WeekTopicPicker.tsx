import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Button } from '../AdminAiAgentTab/styled';
import { CompanyIcon } from './AdminCompaniesTab.icons';
import type { texts } from './CompanySchedule.i18n';
import { TopicEditor, TopicField, TopicTag } from './CompanySchedule.styled';
import { ComboOption, ComboPanel } from './styled';

type Texts = typeof texts.he;

const TOPIC_JOIN = ' + ';
const MAX_TOPICS = 2;
const TOPIC_MAX = 200;

const sameTopic = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export default function WeekTopicPicker({ initial, topics, label, t, disabled, onSave, onCancel }: {
  initial: string;
  topics: string[];
  label: string;
  t: Texts;
  disabled: boolean;
  onSave: (topic: string) => void;
  onCancel: () => void;
}) {
  const [chosen, setChosen] = useState(() => initial.split(TOPIC_JOIN).map((topic) => topic.trim()).filter(Boolean).slice(0, MAX_TOPICS));
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const full = chosen.length >= MAX_TOPICS;
  const needle = query.trim();
  const isChosen = (topic: string) => chosen.some((picked) => sameTopic(picked, topic));
  const matches = topics.filter((topic) => !isChosen(topic) && topic.toLowerCase().includes(needle.toLowerCase()));
  const typedIsNew = needle !== '' && !isChosen(needle) && !topics.some((topic) => sameTopic(topic, needle));
  const options = typedIsNew ? [...matches, needle] : matches;
  const showList = open && !full && options.length > 0;

  const add = (topic: string) => {
    setChosen((current) => [...current, topic].slice(0, MAX_TOPICS));
    setQuery('');
    setActive(-1);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave((needle && !full ? [...chosen, needle] : chosen).join(TOPIC_JOIN));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => Math.min(options.length - 1, Math.max(0, current + step)));
    } else if (event.key === 'Enter' && showList && active >= 0) {
      event.preventDefault();
      add(options[active]);
    } else if (event.key === 'Escape' && showList) {
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === 'Backspace' && query === '' && chosen.length > 0) {
      setChosen((current) => current.slice(0, -1));
    }
  };

  return (
    <TopicEditor onSubmit={submit} onKeyDown={(event) => { if (event.key === 'Escape') onCancel(); }}>
      <TopicField>
        {chosen.map((topic) => (
          <TopicTag key={topic}>
            <bdi>{topic}</bdi>
            <button type="button" aria-label={t.topicRemove(topic)} onClick={() => setChosen((current) => current.filter((picked) => picked !== topic))}>
              <CompanyIcon name="x" size={12} stroke={2.4} />
            </button>
          </TopicTag>
        ))}
        {!full && (
          <input
            role="combobox"
            aria-label={label}
            aria-expanded={showList}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
            autoFocus
            value={query}
            maxLength={TOPIC_MAX}
            placeholder={chosen.length > 0 ? t.topicAnother : t.topicSearch}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
              setActive(-1);
            }}
            onFocus={() => setOpen(true)}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
          />
        )}
        {showList && (
          <ComboPanel id={listId} role="listbox" aria-label={label} style={{ width: '100%' }}>
            {options.map((option, index) => (
              <ComboOption
                key={option}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                $active={index === active}
                $selected={false}
                style={{ whiteSpace: 'normal' }}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => add(option)}
              >
                <bdi>{typedIsNew && index === options.length - 1 ? t.topicNew(option) : option}</bdi>
              </ComboOption>
            ))}
          </ComboPanel>
        )}
      </TopicField>
      <Button type="submit" $small $variant="primary" disabled={disabled}>{t.save}</Button>
      <Button type="button" $small onClick={onCancel}>{t.cancel}</Button>
    </TopicEditor>
  );
}
