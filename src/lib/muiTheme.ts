// MUI's theme, built from the design tokens (src/styles/tokens.ts), so every MUI piece the app uses
// (the server-paged KpiTable on material-react-table, its filter popovers, the export dialog and
// snackbar) wears HCG's look: Figtree, charcoal primary, the magenta accent-deep as secondary,
// neutral hairlines, 4px corners, no MUI blue. CssBaseline is not used: Tailwind owns the page's base styles.
//
// material-react-table puts its own `sx` on head and body cells (bold heads, its paddings); an sx
// wins over a theme override, so the table's cell styles are exported here (TABLE_SX) for
// KpiTable to hand over as its own sx, and its surfaces as MRT_THEME.
import { createTheme, type Theme } from "@mui/material/styles";
import { COLORS, FONT_SANS, RADII, SHADOWS, TYPE } from "@/styles/tokens";

const px = (n: number) => `${n}px`;
const role = (r: keyof typeof TYPE) => ({ fontSize: px(TYPE[r].size), lineHeight: px(TYPE[r].line), fontWeight: TYPE[r].weight });
const TABULAR = { fontVariantNumeric: "tabular-nums" } as const;
const FOCUS = { outline: `2px solid ${COLORS.accent}`, outlineOffset: 2 } as const;

export const muiTheme: Theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: COLORS.primary, dark: COLORS.ink, light: COLORS["primary-hover"], contrastText: COLORS.surface },
    secondary: { main: COLORS["accent-deep"], contrastText: COLORS.surface },
    error: { main: COLORS["bad-ink"], contrastText: COLORS.surface },
    warning: { main: COLORS["watch-ink"], contrastText: COLORS.surface },
    success: { main: COLORS.good, contrastText: COLORS.surface },
    info: { main: COLORS.primary, contrastText: COLORS.surface },
    text: { primary: COLORS.ink, secondary: COLORS.sub, disabled: COLORS.faint },
    divider: COLORS.rule,
    background: { default: COLORS.surface, paper: COLORS.surface },
    action: { hover: COLORS["surface-tint"], selected: COLORS.selected, disabled: COLORS.faint, disabledBackground: COLORS["surface-tint"] },
  },
  shape: { borderRadius: RADII.control },
  typography: {
    fontFamily: FONT_SANS,
    fontSize: TYPE.body.size,
    body1: role("body"),
    body2: role("body-sm"),
    caption: role("meta"),
    button: { ...role("body-sm"), fontWeight: 600, textTransform: "none" },
    h6: role("title"),
  },
  components: {
    MuiButtonBase: { defaultProps: { disableRipple: true } },
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: {
        root: {
          minHeight: 36, padding: "0 14px", borderRadius: RADII.control, textTransform: "none", fontWeight: 600, boxShadow: "none",
          "&.Mui-focusVisible": FOCUS,
          "&.Mui-disabled": { color: COLORS.faint, boxShadow: "none" },
        },
        sizeSmall: { minHeight: 32, padding: "0 12px" },
        contained: { backgroundColor: COLORS.primary, color: COLORS.surface, "&:hover": { backgroundColor: COLORS["primary-hover"], boxShadow: "none" } },
        outlined: { backgroundColor: COLORS.surface, color: COLORS.ink, borderColor: COLORS["rule-strong"], "&:hover": { backgroundColor: COLORS["surface-tint"], borderColor: COLORS["rule-strong"] } },
        text: { color: COLORS.ink, "&:hover": { backgroundColor: COLORS["surface-tint"] } },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: { color: COLORS.sub, "&:hover": { backgroundColor: COLORS["surface-tint"], color: COLORS.ink }, "&.Mui-focusVisible": FOCUS, "&.Mui-disabled": { color: COLORS.faint } },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          backgroundColor: COLORS.surface, borderRadius: RADII.control, color: COLORS.ink, ...role("body"),
          "& .MuiOutlinedInput-notchedOutline": { borderColor: COLORS["field-edge"] },
          "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: COLORS.ink },
          "&.Mui-focused .MuiOutlinedInput-notchedOutline": { borderColor: COLORS.ink, borderWidth: 1 },
          "&.Mui-focused": FOCUS,
          caretColor: COLORS["accent-deep"],
        },
        input: { "&::placeholder": { color: COLORS.placeholder, opacity: 1 } },
        // A small field (a table's search) is 36px tall, as DESIGN.md's input.
        sizeSmall: { "& .MuiOutlinedInput-input": { paddingTop: 7, paddingBottom: 7 } },
      },
    },
    MuiInputLabel: { styleOverrides: { root: { color: COLORS.sub, "&.Mui-focused": { color: COLORS.ink } } } },
    MuiInputAdornment: { styleOverrides: { root: { color: COLORS.sub } } },
    MuiPaper: {
      defaultProps: { elevation: 0 },
      styleOverrides: { root: { backgroundImage: "none" }, rounded: { borderRadius: RADII.card }, outlined: { borderColor: COLORS.rule } },
    },
    MuiPopover: { styleOverrides: { paper: { borderRadius: RADII.control, border: `1px solid ${COLORS.rule}`, boxShadow: SHADOWS.overlay } } },
    MuiMenu: { styleOverrides: { paper: { borderRadius: RADII.control, border: `1px solid ${COLORS.rule}`, boxShadow: SHADOWS.overlay } } },
    MuiMenuItem: { styleOverrides: { root: { ...role("body-sm"), color: COLORS.ink, minHeight: 32, borderRadius: RADII.mark, "&:hover": { backgroundColor: COLORS["surface-tint"] }, "&.Mui-selected": { backgroundColor: COLORS.surface, color: COLORS["accent-deep"], fontWeight: 600 }, "&.Mui-selected:hover": { backgroundColor: COLORS["surface-tint"] } } } },
    MuiDialog: { styleOverrides: { paper: { borderRadius: RADII.card, boxShadow: SHADOWS.overlay, padding: 8 } } },
    MuiDialogTitle: { styleOverrides: { root: { ...role("title"), color: COLORS.ink } } },
    MuiDialogContentText: { styleOverrides: { root: { ...role("body"), color: COLORS["ink-2"] } } },
    MuiSnackbarContent: { styleOverrides: { root: { backgroundColor: COLORS.ink, color: COLORS.surface, borderRadius: RADII.control, ...role("body") } } },
    // The filled error alert (KpiTable's export notice) takes palette.error: bad-ink, white words.
    MuiAlert: { styleOverrides: { root: { borderRadius: RADII.control, ...role("body"), boxShadow: SHADOWS.overlay } } },
    MuiCheckbox: { defaultProps: { color: "primary" }, styleOverrides: { root: { color: COLORS["field-edge"] } } },
    MuiRadio: { defaultProps: { color: "primary" }, styleOverrides: { root: { color: COLORS["field-edge"] } } },
    MuiChip: {
      styleOverrides: {
        root: { height: 32, borderRadius: RADII.control, ...role("meta"), backgroundColor: COLORS["accent-tint"], color: COLORS["accent-deep"], fontWeight: 600, border: `1px solid ${COLORS.accent}` },
        deleteIcon: { color: COLORS["accent-deep"], "&:hover": { color: COLORS["accent-hover"] } },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: { borderBottomColor: COLORS.line, ...TABULAR },
        head: { ...role("meta"), fontWeight: 600, color: COLORS.sub, backgroundColor: COLORS["surface-sunk"], textTransform: "none" },
        body: { ...role("body-sm"), color: COLORS.ink },
        footer: { ...role("body-sm"), fontWeight: 600, color: COLORS.ink, backgroundColor: COLORS.selected },
      },
    },
    MuiTablePagination: {
      styleOverrides: { root: { color: COLORS.sub, ...TABULAR }, selectLabel: role("meta"), displayedRows: role("meta"), input: role("meta") },
    },
    MuiTooltip: {
      styleOverrides: { tooltip: { backgroundColor: COLORS.ink, color: COLORS.surface, ...role("meta"), borderRadius: RADII.mark, padding: "6px 8px" }, arrow: { color: COLORS.ink } },
    },
    MuiLinearProgress: {
      styleOverrides: { root: { backgroundColor: COLORS["surface-tint"] }, bar: { backgroundColor: COLORS.accent } },
    },
    MuiSkeleton: { styleOverrides: { root: { backgroundColor: COLORS.skeleton } } },
  },
});

/** The surfaces material-react-table paints itself. */
export const MRT_THEME = {
  baseBackgroundColor: COLORS.surface,
  menuBackgroundColor: COLORS.surface,
  pinnedRowBackgroundColor: COLORS["surface-sunk"],
  selectedRowBackgroundColor: COLORS.selected,
  matchHighlightColor: COLORS["accent-tint"],
  draggingBorderColor: COLORS.accent,
  cellNavigationOutlineColor: COLORS.accent,
};

/** The cells' own sx (DESIGN.md "Table"): a 36px sentence-case head on the ledger well, 40px rows
 *  of body-sm ink with 12px side padding, tabular figures, a total row on the selected wash. */
export const TABLE_SX = {
  head: { ...role("meta"), fontWeight: 600, color: COLORS.sub, backgroundColor: COLORS["surface-sunk"], padding: "8px 12px", verticalAlign: "bottom", ...TABULAR },
  body: { ...role("body-sm"), color: COLORS.ink, padding: "10px 12px", height: 40, ...TABULAR },
  footer: { ...role("body-sm"), fontWeight: 600, color: COLORS.ink, backgroundColor: COLORS.selected, padding: "10px 12px", whiteSpace: "nowrap", ...TABULAR },
  /** A row that opens something: the pointer and a hover wash; other rows stay still. */
  clickableRow: { cursor: "pointer", "&:hover td": { backgroundColor: COLORS["surface-sunk"] } },
  /** The frame, unless the table is inside a Card (cards are never nested). */
  frame: { borderRadius: px(RADII.card), border: `1px solid ${COLORS.rule}`, boxShadow: "none", overflow: "hidden" },
  bare: { border: "none", boxShadow: "none", borderRadius: 0, backgroundColor: "transparent" },
} as const;
