import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Clipboard from 'expo-clipboard';
import { cacheDirectory, readAsStringAsync, writeAsStringAsync } from 'expo-file-system/legacy';
import { colors, formatCAD } from '@bankingbook/ui';
import {
  parseScreenshotLines,
  dedupeScreenshotTxns,
  duplicateNote,
  findDuplicates,
  type ExpenseLike,
} from '@bankingbook/core';

import { Button, Input, Sheet } from './ui';
import { CategoryPicker } from './CategoryPicker';
import { useStore } from '@/lib/store';
import {
  parseFile,
  txnsFromCsv,
  applyMerchantRules,
  normalizeMerchant,
  guessCategory,
  type ParseResult,
  type CsvMapping,
  type Txn,
} from '@/lib/import-transactions';
import { todayKey } from '@/lib/dates';
import { recognizeText } from '../../modules/screenshot-ocr';

/** Where each bank's export lives; shown above the import options. */
const BANK_TIPS: [string, string][] = [
  ['Amex', 'Microsoft Money / QIF'],
  ['TD', 'Microsoft Money / Quicken / QuickBooks'],
  ['BMO', 'OFX'],
  ['', "Check other banks' options"],
];

interface ReviewRow {
  id: string;
  date: string;
  name: string;
  category: string;
  amount: number; // positive
  credit: boolean; // money in
  included: boolean;
}

/** A review row as the duplicate check wants it. */
const toExpense = (r: ReviewRow) => ({
  date: r.date,
  description: r.name,
  amount: r.amount,
  credit: r.credit,
});

export function ImportSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const store = useStore();
  const [status, setStatus] = useState<'idle' | 'loading' | 'review' | 'error'>('idle');
  const [error, setError] = useState('');
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [mapping, setMapping] = useState<CsvMapping | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showCols, setShowCols] = useState(false);

  function buildRows(txns: Txn[]): ReviewRow[] {
    return txns.map((t, i) => {
      const rule = applyMerchantRules(t.description, store.merchantRules);
      const name = rule?.name?.trim() || normalizeMerchant(t.description, store.descriptions);
      const category = rule?.category || store.categoryFor(name) || guessCategory(name);
      return {
        id: String(i),
        date: t.date ?? `${store.monthKey}-01`,
        name,
        category,
        amount: Math.abs(t.amount),
        credit: t.amount >= 0,
        included: t.amount < 0,
      };
    });
  }

  /** What the book already has on these rows' dates. */
  function inBook(list: ReviewRow[]): ExpenseLike[] {
    const dates = list.map((r) => r.date).sort();
    if (dates.length === 0) return [];
    return [
      ...store.expenseRowsInRange(dates[0]!, dates[dates.length - 1]!),
      ...store.plans.flatMap((p) =>
        p.payments.map((x) => ({ date: x.date, amount: x.amount, description: p.name })),
      ),
    ];
  }
  // Worked out from the rows as they are now, so edits count.
  const duplicates = useMemo(
    () => findDuplicates(rows.map(toExpense), inBook(rows)),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- inBook only reads the store
    [rows, store],
  );

  /** Review these, with what's already in the book left unticked. */
  function review(txns: Txn[]) {
    const list = buildRows(txns);
    const found = findDuplicates(list.map(toExpense), inBook(list));
    setRows(list.map((r, i) => (found[i]?.sameName ? { ...r, included: false } : r)));
  }

  async function pick() {
    setError('');
    try {
      const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
      if (res.canceled) return;
      const asset = res.assets[0];
      if (!asset) return;
      if (asset.mimeType?.startsWith('image/') || /\.(png|jpe?g|heic|heif|webp)$/i.test(asset.name)) {
        return importImages([asset.uri]);
      }
      setStatus('loading');
      const text = await readAsStringAsync(asset.uri);
      const p = parseFile(asset.name, text);
      const txns = p.kind === 'csv' ? txnsFromCsv(p.table, p.mapping) : p.txns;
      if (txns.length === 0) {
        setError('No transactions found in that file.');
        setStatus('error');
        return;
      }
      setParsed(p);
      setMapping(p.kind === 'csv' ? p.mapping : null);
      review(txns);
      setStatus('review');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that file.');
      setStatus('error');
    }
  }

  async function pickPhotos() {
    setError('');
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        selectionLimit: 10,
        quality: 1,
      });
      if (res.canceled || res.assets.length === 0) return;
      await importImages(res.assets.map((a) => a.uri));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not open your photos.');
      setStatus('error');
    }
  }

  /** Reads the clipboard directly. Used only where Apple's Paste button isn't
   *  available (Android, iOS < 16): on iOS 16+ a direct read like this shows
   *  the "Allow Paste" prompt every time. */
  async function pasteScreenshot() {
    setError('');
    try {
      const img = (await Clipboard.hasImageAsync())
        ? await Clipboard.getImageAsync({ format: 'png' })
        : null;
      if (!img) {
        setError('No screenshot on the clipboard. Copy one first, then paste.');
        setStatus('error');
        return;
      }
      await importPastedImage(img.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not paste that screenshot.');
      setStatus('error');
    }
  }

  /** A pasted image arrives as a base64 data URI, from either paste path. */
  async function importPastedImage(dataUri: string) {
    setError('');
    try {
      // The native text reader takes a file, so park the pasted image in the cache.
      const uri = `${cacheDirectory}paste-${Date.now()}.png`;
      await writeAsStringAsync(uri, dataUri.replace(/^data:image\/\w+;base64,/, ''), {
        encoding: 'base64',
      });
      await importImages([uri]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not paste that screenshot.');
      setStatus('error');
    }
  }

  /** Screenshots are read on the device, then reviewed like a file import. */
  async function importImages(uris: string[]) {
    setError('');
    try {
      setStatus('loading');
      const today = todayKey();
      const txns: Txn[] = [];
      for (const uri of uris) {
        const { lines, height } = await recognizeText(uri);
        txns.push(...parseScreenshotLines(lines, { today, imageHeight: height }));
      }
      const unique = dedupeScreenshotTxns(txns);
      if (unique.length === 0) {
        setError('No transactions found. Try a clear, uncropped screenshot of the transaction list.');
        setStatus('error');
        return;
      }
      setParsed(null);
      setMapping(null);
      review(unique);
      setStatus('review');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read that screenshot.');
      setStatus('error');
    }
  }

  /** Re-derive rows after the user adjusts CSV column mapping. */
  function applyMapping(next: CsvMapping) {
    if (!parsed || parsed.kind !== 'csv') return;
    setMapping(next);
    review(txnsFromCsv(parsed.table, next));
  }

  function updateRow(id: string, patch: Partial<ReviewRow>) {
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  function importAll() {
    for (const r of rows) {
      if (!r.included) continue;
      store.addCategory(r.category);
      store.addDescription(r.name);
      store.addExpense({
        type: 'one_time',
        date: r.date,
        amount: r.amount,
        category: r.category,
        description: r.name,
      });
    }
    close();
  }

  function close() {
    setStatus('idle');
    setRows([]);
    setParsed(null);
    setMapping(null);
    setEditingId(null);
    setShowCols(false);
    setError('');
    onClose();
  }

  const count = rows.filter((r) => r.included).length;
  const total = rows.filter((r) => r.included).reduce((s, r) => s + r.amount, 0);

  return (
    <Sheet visible={visible} onClose={close} title="Import Transactions">
      {status === 'idle' || status === 'error' ? (
        <View className="gap-3">
          <View className="gap-1">
            {BANK_TIPS.map(([bank, formats]) => (
              <View key={bank} className="flex-row gap-2">
                <Text className="text-sm text-gray-500">•</Text>
                <Text className="flex-1 text-sm text-gray-500">
                  {bank ? <Text className="font-medium text-gray-600">{bank}</Text> : null}
                  {bank ? ` → ${formats}` : formats}
                </Text>
              </View>
            ))}
          </View>
          <View className="overflow-hidden rounded-xl border border-gray-200">
            <SourceRow icon="images-outline" label="Photos" onPress={pickPhotos} />
            <SourceRow icon="folder-outline" label="Files" onPress={pick} />
            {/* On iOS 16+ the paste goes through Apple's own Paste button: a tap
                on it counts as the user pasting, so iOS never shows the
                "Allow Paste" prompt that a direct clipboard read triggers. */}
            {Clipboard.isPasteButtonAvailable ? (
              <PasteButtonRow onPaste={(dataUri) => void importPastedImage(dataUri)} />
            ) : (
              <SourceRow
                icon="clipboard-outline"
                label="Paste Screenshot"
                onPress={pasteScreenshot}
                last
              />
            )}
          </View>
          <Text className="text-center text-xs text-gray-400">
            Screenshots are read on your phone and never uploaded.
          </Text>
          {status === 'error' ? (
            <Text className="text-center text-sm text-red-500">{error}</Text>
          ) : null}
        </View>
      ) : status === 'loading' ? (
        <View className="py-8">
          <ActivityIndicator color={colors.gray[700]} />
        </View>
      ) : (
        <View className="gap-3">
          {parsed?.kind === 'csv' && mapping ? (
            <View>
              <Pressable
                onPress={() => setShowCols((s) => !s)}
                className="flex-row items-center justify-between rounded-lg border border-gray-200 bg-gray-50 p-2"
              >
                <Text className="text-sm font-medium text-gray-600">Wrong columns? Adjust</Text>
                <Ionicons name={showCols ? 'chevron-up' : 'chevron-down'} size={16} color={colors.gray[400]} />
              </Pressable>
              {showCols ? (
                <CsvMappingEditor parsed={parsed} mapping={mapping} onChange={applyMapping} />
              ) : null}
            </View>
          ) : null}

          <Text className="text-sm text-gray-500">
            {count} selected · {formatCAD(total)}
          </Text>

          <ScrollView className="max-h-80" keyboardShouldPersistTaps="handled">
            {rows.map((r, i) => (
              <View key={r.id} className="border-b border-gray-100 py-2">
                <View className="flex-row items-center gap-2">
                  <Pressable onPress={() => updateRow(r.id, { included: !r.included })} hitSlop={6}>
                    <Ionicons
                      name={r.included ? 'checkbox' : 'square-outline'}
                      size={22}
                      color={r.included ? colors.brand.DEFAULT : colors.gray[300]}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => setEditingId(editingId === r.id ? null : r.id)}
                    className="flex-1"
                  >
                    <Text
                      className={`text-sm ${r.included ? 'text-gray-800' : 'text-gray-400'}`}
                      numberOfLines={1}
                    >
                      {r.name}
                    </Text>
                    <Text className="text-xs text-gray-400">
                      {r.date} · {r.category}
                    </Text>
                    {duplicates[i] ? (
                      <Text className="text-xs font-medium text-amber-700">
                        {duplicateNote(duplicates[i])}
                      </Text>
                    ) : null}
                  </Pressable>
                  <Text className={`text-sm font-medium ${r.included ? 'text-gray-900' : 'text-gray-400'}`}>
                    {formatCAD(r.amount)}
                  </Text>
                  <Ionicons
                    name={editingId === r.id ? 'chevron-up' : 'pencil-outline'}
                    size={16}
                    color={colors.gray[400]}
                  />
                </View>

                {editingId === r.id ? (
                  <View className="mt-2 gap-2 pl-7">
                    <Input value={r.name} onChangeText={(v) => updateRow(r.id, { name: v })} placeholder="Name" />
                    <CategoryPicker value={r.category} onChange={(v) => updateRow(r.id, { category: v })} />
                  </View>
                ) : null}
              </View>
            ))}
          </ScrollView>

          <Button
            title={`Add ${count} Expense${count === 1 ? '' : 's'}`}
            onPress={importAll}
            disabled={count === 0}
          />
        </View>
      )}
    </Sheet>
  );
}

function SourceRow({
  icon,
  label,
  onPress,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`flex-row items-center gap-3 bg-white px-4 py-3 active:bg-gray-50 ${last ? '' : 'border-b border-gray-100'}`}
    >
      <Ionicons name={icon} size={20} color={colors.gray[500]} />
      <Text className="flex-1 text-base text-gray-800">{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.gray[300]} />
    </Pressable>
  );
}

/**
 * The last source row on iOS 16+: same look as SourceRow, with Apple's native
 * Paste button (UIPasteControl) where the chevron would be. Apple fixes its
 * "Paste" label and icon, so the row's label says what gets pasted. It accepts
 * images only, so it stays greyed out until a screenshot is on the clipboard.
 */
function PasteButtonRow({ onPaste }: { onPaste: (dataUri: string) => void }) {
  return (
    <View className="flex-row items-center gap-3 bg-white px-4 py-2.5">
      <Ionicons name="clipboard-outline" size={20} color={colors.gray[500]} />
      <Text className="flex-1 text-base text-gray-800">Screenshot on clipboard</Text>
      <Clipboard.ClipboardPasteButton
        acceptedContentTypes={['image']}
        imageOptions={{ format: 'png' }}
        displayMode="iconAndLabel"
        cornerStyle="capsule"
        backgroundColor={colors.brand.DEFAULT}
        foregroundColor={colors.white}
        // Without an explicit size the native control doesn't render.
        style={{ width: 96, height: 34 }}
        onPress={(data) => {
          if (data.type === 'image') onPaste(data.data);
        }}
      />
    </View>
  );
}

/* ---- CSV column mapping editor ---- */
function MappingColRow({
  label,
  value,
  onSet,
  columns,
  header,
  sample,
}: {
  label: string;
  value: number;
  onSet: (c: number) => void;
  columns: number[];
  header: (c: number) => string;
  sample: (c: number) => string;
}) {
  return (
    <View>
      <Text className="mb-1 text-xs text-gray-500">{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View className="flex-row gap-1.5">
          {columns.map((c) => (
            <Pressable
              key={c}
              onPress={() => onSet(c)}
              className={`rounded-lg border px-2 py-1 ${value === c ? 'border-brand bg-brand-50' : 'border-gray-200'}`}
            >
              <Text className="text-xs text-gray-700">{header(c)}</Text>
              <Text className="text-3xs text-gray-400">{sample(c)}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function MappingToggle({
  options,
  value,
  onPick,
}: {
  options: { label: string; val: string }[];
  value: string;
  onPick: (v: string) => void;
}) {
  return (
    <View className="flex-row gap-2">
      {options.map((o) => (
        <Pressable
          key={o.val}
          onPress={() => onPick(o.val)}
          className={`flex-1 items-center rounded-lg border py-1.5 ${value === o.val ? 'border-brand bg-brand-50' : 'border-gray-200'}`}
        >
          <Text className={`text-xs ${value === o.val ? 'font-medium text-brand-700' : 'text-gray-600'}`}>
            {o.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function CsvMappingEditor({
  parsed,
  mapping,
  onChange,
}: {
  parsed: Extract<ParseResult, { kind: 'csv' }>;
  mapping: CsvMapping;
  onChange: (m: CsvMapping) => void;
}) {
  const columns = Array.from({ length: parsed.columnCount }, (_, i) => i);
  const dataRows = mapping.hasHeader ? parsed.table.slice(1) : parsed.table;
  const header = (c: number) =>
    (mapping.hasHeader ? parsed.table[0]?.[c] : '') || `Col ${c + 1}`;
  const sample = (c: number) => (dataRows[0]?.[c] ?? '').slice(0, 12) || '-';
  const cols = (label: string, value: number, set: (c: number) => void) => (
    <MappingColRow label={label} value={value} onSet={set} columns={columns} header={header} sample={sample} />
  );

  return (
    <View className="mt-2 gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
      <MappingToggle
        options={[
          { label: 'Has header row', val: 'yes' },
          { label: 'No header', val: 'no' },
        ]}
        value={mapping.hasHeader ? 'yes' : 'no'}
        onPick={(v) => onChange({ ...mapping, hasHeader: v === 'yes' })}
      />
      {cols('Date column', mapping.dateCol, (c) => onChange({ ...mapping, dateCol: c }))}
      {cols('Description column', mapping.descCol, (c) => onChange({ ...mapping, descCol: c }))}
      <MappingToggle
        options={[
          { label: 'Single amount', val: 'single' },
          { label: 'Debit + Credit', val: 'split' },
        ]}
        value={mapping.mode}
        onPick={(v) => onChange({ ...mapping, mode: v as 'single' | 'split' })}
      />
      {mapping.mode === 'single' ? (
        <>
          {cols('Amount column', mapping.amountCol, (c) => onChange({ ...mapping, amountCol: c }))}
          <MappingToggle
            options={[
              { label: 'Spending is negative', val: 'neg' },
              { label: 'Spending is positive', val: 'pos' },
            ]}
            value={mapping.spendingSign}
            onPick={(v) => onChange({ ...mapping, spendingSign: v as 'neg' | 'pos' })}
          />
        </>
      ) : (
        <>
          {cols('Debit (spending) column', mapping.debitCol, (c) => onChange({ ...mapping, debitCol: c }))}
          {cols('Credit column', mapping.creditCol, (c) => onChange({ ...mapping, creditCol: c }))}
        </>
      )}
    </View>
  );
}
