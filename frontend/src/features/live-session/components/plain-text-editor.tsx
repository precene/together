import { useEffect, useLayoutEffect, useRef } from 'react'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import {
  Annotation,
  Compartment,
  EditorState,
  Transaction,
} from '@codemirror/state'
import { EditorView, keymap, lineNumbers, placeholder } from '@codemirror/view'

const remoteSyncAnnotation = Annotation.define<boolean>()

type PlainTextEditorProps = {
  disabled: boolean
  onChange: (value: string) => void
  value: string
}

const editorTheme = EditorView.theme({
  '&': {
    height: '100%',
    minHeight: '0',
    backgroundColor: 'transparent',
    color: 'var(--foreground)',
    fontSize: '15px',
  },
  '&.cm-focused': {
    outline: 'none',
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily:
      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace',
    lineHeight: '1.75',
  },
  '.cm-content': {
    minHeight: '100%',
    padding: '0 0 0 0.5rem',
    caretColor: 'var(--foreground)',
  },
  '.cm-line': {
    padding: '0',
  },
  '.cm-gutters': {
    border: '0',
    backgroundColor: 'var(--muted)',
    color: 'var(--muted-foreground)',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    minWidth: '2.5rem',
    padding: '0 0.5rem 0 0.375rem',
    textAlign: 'right',
  },
  '.cm-activeLine, .cm-activeLineGutter': {
    backgroundColor: 'transparent',
  },
  '.cm-placeholder': {
    color: 'color-mix(in oklch, var(--muted-foreground) 70%, transparent)',
  },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': {
    backgroundColor: 'var(--accent)',
  },
})

function editorMode(disabled: boolean) {
  return [
    EditorState.readOnly.of(disabled),
    EditorView.editable.of(!disabled),
    EditorView.contentAttributes.of({
      'aria-disabled': String(disabled),
      'aria-label': 'Shared text editor',
      'aria-multiline': 'true',
      autocapitalize: 'off',
      autocorrect: 'off',
      spellcheck: 'false',
    }),
  ]
}

function getMinimalChange(currentValue: string, nextValue: string) {
  let prefixLength = 0

  while (
    prefixLength < currentValue.length &&
    prefixLength < nextValue.length &&
    currentValue[prefixLength] === nextValue[prefixLength]
  ) {
    prefixLength += 1
  }

  let suffixLength = 0

  while (
    suffixLength < currentValue.length - prefixLength &&
    suffixLength < nextValue.length - prefixLength &&
    currentValue[currentValue.length - 1 - suffixLength] ===
      nextValue[nextValue.length - 1 - suffixLength]
  ) {
    suffixLength += 1
  }

  return {
    from: prefixLength,
    to: currentValue.length - suffixLength,
    insert: nextValue.slice(prefixLength, nextValue.length - suffixLength),
  }
}

export function PlainTextEditor({
  disabled,
  onChange,
  value,
}: PlainTextEditorProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const onChangeRef = useRef(onChange)
  const modeCompartmentRef = useRef(new Compartment())
  const initialDisabledRef = useRef(disabled)
  const initialValueRef = useRef(value)

  useEffect(() => {
    onChangeRef.current = onChange
  }, [onChange])

  useLayoutEffect(() => {
    const parent = containerRef.current

    if (!parent) {
      return
    }

    const view = new EditorView({
      parent,
      state: EditorState.create({
        doc: initialValueRef.current,
        extensions: [
          lineNumbers(),
          EditorView.lineWrapping,
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          placeholder('Start typing or paste text here…'),
          editorTheme,
          modeCompartmentRef.current.of(editorMode(initialDisabledRef.current)),
          EditorView.updateListener.of((update) => {
            if (
              update.docChanged &&
              !update.transactions.every((transaction) =>
                transaction.annotation(remoteSyncAnnotation),
              )
            ) {
              onChangeRef.current(update.state.doc.toString())
            }
          }),
        ],
      }),
    })

    viewRef.current = view

    return () => {
      viewRef.current = null
      view.destroy()
    }
  }, [])

  useEffect(() => {
    const view = viewRef.current

    if (!view) {
      return
    }

    view.dispatch({
      effects: modeCompartmentRef.current.reconfigure(editorMode(disabled)),
    })
  }, [disabled])

  useEffect(() => {
    const view = viewRef.current

    if (!view) {
      return
    }

    const currentValue = view.state.doc.toString()

    if (currentValue === value) {
      return
    }

    view.dispatch({
      changes: getMinimalChange(currentValue, value),
      annotations: [
        Transaction.addToHistory.of(false),
        remoteSyncAnnotation.of(true),
      ],
    })
  }, [value])

  return <div className="h-full min-h-0 w-full" ref={containerRef} />
}
