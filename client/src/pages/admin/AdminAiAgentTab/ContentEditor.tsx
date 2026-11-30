import { useTranslations } from '../../../context/LanguageContext';
import { texts } from './AdminAiAgentTab.i18n';
import { Button, EditorBlock, EditorLabel, Row, TextArea, TextInput } from './styled';

type Texts = typeof texts.he;
type Value = unknown;

const HIDDEN_KEYS = ['sourceIds'];
const LONG_KEYS = ['content', 'clue', 'introText', 'description', 'explanation', 'successMessage'];
const FIXED_LENGTH_KEYS = ['answers', 'wrong'];

function label(t: Texts, key: string): string {
  return t[`f_${key}` as keyof Texts] ?? key;
}

function isRecord(value: Value): value is Record<string, Value> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function FieldEditor({ name, value, onChange, t }: { name: string; value: Value; onChange: (next: Value) => void; t: Texts }) {
  if (typeof value === 'string') {
    const long = LONG_KEYS.includes(name) || value.length > 90;
    return (
      <EditorBlock>
        <EditorLabel>{label(t, name)}</EditorLabel>
        {long
          ? <TextArea value={value} onChange={(e) => onChange(e.target.value)} rows={name === 'content' ? 6 : 3} />
          : <TextInput value={value} onChange={(e) => onChange(e.target.value)} />}
      </EditorBlock>
    );
  }
  if (typeof value === 'boolean') {
    return (
      <Row>
        <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
        <EditorLabel>{label(t, name)}</EditorLabel>
      </Row>
    );
  }
  if (typeof value === 'number') {
    const oneBased = name === 'correctIndex';
    return (
      <EditorBlock>
        <EditorLabel>{label(t, name)}</EditorLabel>
        <TextInput
          type="number"
          min={oneBased ? 1 : undefined}
          max={oneBased ? 4 : undefined}
          value={oneBased ? value + 1 : value}
          onChange={(e) => onChange(oneBased ? Number(e.target.value) - 1 : Number(e.target.value))}
        />
      </EditorBlock>
    );
  }
  if (Array.isArray(value)) {
    const fixed = FIXED_LENGTH_KEYS.includes(name);
    const update = (index: number, next: Value) => onChange(value.map((v, i) => (i === index ? next : v)));
    const remove = (index: number) => onChange(value.filter((_, i) => i !== index));
    return (
      <EditorBlock>
        <EditorLabel>{label(t, name)}</EditorLabel>
        {value.map((item, index) => (
          <Row key={index} style={{ alignItems: 'flex-start' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              {isRecord(item)
                ? <ObjectEditor value={item} onChange={(next) => update(index, next)} t={t} />
                : <TextInput value={String(item ?? '')} onChange={(e) => update(index, e.target.value)} style={{ width: '100%' }} />}
            </div>
            {!fixed && value.length > 1 && (
              <Button type="button" $variant="danger" onClick={() => remove(index)}>{t.removeItem}</Button>
            )}
          </Row>
        ))}
      </EditorBlock>
    );
  }
  if (isRecord(value)) return <ObjectEditor value={value} onChange={onChange} t={t} />;
  return null;
}

function ObjectEditor({ value, onChange, t }: { value: Record<string, Value>; onChange: (next: Record<string, Value>) => void; t: Texts }) {
  return (
    <>
      {Object.entries(value).filter(([key]) => !HIDDEN_KEYS.includes(key)).map(([key, v]) => (
        <FieldEditor key={key} name={key} value={v} t={t} onChange={(next) => onChange({ ...value, [key]: next })} />
      ))}
    </>
  );
}

export default function ContentEditor({ value, onChange }: { value: Record<string, unknown>; onChange: (next: Record<string, unknown>) => void }) {
  const t = useTranslations(texts);
  return <ObjectEditor value={value} onChange={onChange} t={t} />;
}
