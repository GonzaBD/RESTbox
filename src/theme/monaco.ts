import { lagoonDark, lagoonLight } from './tokens';

let registered = false;

// Called from each Monaco Editor's beforeMount with the monaco instance
// provided by @monaco-editor/react. Avoids importing monaco-editor at app
// startup (which can block/fail first render in packaged Electron).
export function defineLagoonThemes(monaco: any) {
  if (registered) return;
  registered = true;
  const d = lagoonDark;
  monaco.editor.defineTheme('restbox-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '647983', fontStyle: 'italic' },
      { token: 'keyword', foreground: '38BDF8' },
      { token: 'string', foreground: 'C5D86D' },
      { token: 'number', foreground: 'FBBF24' },
      { token: 'type', foreground: '60A5FA' },
      { token: 'delimiter', foreground: '9AADB5' },
      { token: 'variable', foreground: 'E6F0F2' },
    ],
    colors: {
      'editor.background': d.background,
      'editor.foreground': d.text,
      'editorCursor.foreground': d.primary,
      'editor.lineHighlightBackground': d.surfaceElevated,
      'editor.selectionBackground': d.primarySubtle,
      'editor.selectionHighlightBackground': d.primarySubtle + 'AA',
      'editorLineNumber.foreground': d.textDisabled,
      'editorLineNumber.activeForeground': d.textSecondary,
      'editorIndentGuide.background1': d.borderSubtle,
      'editorIndentGuide.activeBackground1': d.border,
      'editorBracketMatch.background': d.primarySubtle,
      'editorBracketMatch.border': d.primaryBorder,
      'editorWidget.background': d.surfaceElevated,
      'editorWidget.border': d.border,
      'editorHoverWidget.background': d.surfaceElevated,
      'editorSuggestWidget.background': d.surfaceElevated,
      'editorSuggestWidget.selectedBackground': d.surfaceActive,
      'editorSuggestWidget.border': d.border,
      'editor.rangeHighlightBackground': d.primarySubtle + '66',
      'editor.findRangeHighlightBackground': d.tertiarySubtle,
      'editor.findMatchBackground': d.tertiaryBorder,
      'editor.findMatchHighlightBackground': d.tertiarySubtle + '88',
      'scrollbarSlider.background': d.border + '88',
      'scrollbarSlider.hoverBackground': d.borderStrong + 'AA',
      'scrollbarSlider.activeBackground': d.borderStrong,
    },
  });
  const l = lagoonLight;
  monaco.editor.defineTheme('restbox-light', {
    base: 'vs',
    inherit: true,
    rules: [
      { token: 'comment', foreground: '6E8894', fontStyle: 'italic' },
      { token: 'keyword', foreground: '0284C7' },
      { token: 'string', foreground: '6B7E1F' },
      { token: 'number', foreground: 'B45309' },
      { token: 'type', foreground: '2563EB' },
      { token: 'delimiter', foreground: '47616C' },
      { token: 'variable', foreground: '12262B' },
    ],
    colors: {
      'editor.background': l.surface,
      'editor.foreground': l.text,
      'editorCursor.foreground': l.primary,
      'editor.lineHighlightBackground': l.surfaceHover,
      'editor.selectionBackground': l.primarySubtle,
      'editor.selectionHighlightBackground': l.primarySubtle + 'AA',
      'editorLineNumber.foreground': l.textDisabled,
      'editorLineNumber.activeForeground': l.textSecondary,
      'editorIndentGuide.background1': l.borderSubtle,
      'editorIndentGuide.activeBackground1': l.border,
      'editorBracketMatch.background': l.primarySubtle,
      'editorBracketMatch.border': l.primaryBorder,
      'editorWidget.background': l.surface,
      'editorWidget.border': l.border,
      'editorHoverWidget.background': l.surface,
      'editorSuggestWidget.background': l.surface,
      'editorSuggestWidget.selectedBackground': l.surfaceActive,
      'editorSuggestWidget.border': l.border,
      'editor.rangeHighlightBackground': l.primarySubtle + '66',
      'editor.findRangeHighlightBackground': l.tertiarySubtle,
      'editor.findMatchBackground': l.tertiaryBorder,
      'editor.findMatchHighlightBackground': l.tertiarySubtle + '88',
      'scrollbarSlider.background': l.border + 'AA',
      'scrollbarSlider.hoverBackground': l.borderStrong + 'CC',
      'scrollbarSlider.activeBackground': l.borderStrong,
    },
  });
}

