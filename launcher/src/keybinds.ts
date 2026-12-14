import type { Bindings } from './types'
import { autoCenterOptions, icons, keybindGroups, promptStyleOptions, sprintModeOptions } from './controls'
import { backendText } from './backend-text'
import { t } from './i18n'

/**
 * Keybinds editor: pure key-token helpers plus the tab renderer. Split out of
 * main.ts so the main chunk only pays for it when the keybinds tab opens.
 */

function formatKeyLabel(token: string): string {
  const map: Record<string, string> = {
    Mouse1: t('LMB'),
    Mouse2: t('RMB'),
    Mouse3: t('MMB'),
    Mouse4: t('MB4'),
    Mouse5: t('MB5'),
    WheelUp: t('Wheel ↑'),
    WheelDown: t('Wheel ↓'),
    CapsLock: 'Caps',
    Backspace: 'Bksp',
    Left: '←',
    Up: '↑',
    Right: '→',
    Down: '↓',
  }
  if (map[token]) return map[token]
  if (/^0x[0-9a-f]{2}$/i.test(token)) {
    const code = Number.parseInt(token.slice(2), 16)
    if (code >= 0x70 && code <= 0x7b) return `F${code - 0x6f}`
    if (code >= 0x60 && code <= 0x69) return `Num${code - 0x60}`
    const vkNames: Record<number, string> = {
      0x14: 'Caps',
      0x21: 'PgUp',
      0x22: 'PgDn',
      0x23: 'End',
      0x24: 'Home',
      0x2d: 'Ins',
      0x2e: 'Del',
      0xa0: 'LShift',
      0xa1: 'RShift',
      0xa2: 'LCtrl',
      0xa3: 'RCtrl',
      0xa4: 'LAlt',
      0xa5: 'RAlt',
      0xba: ';',
      0xbb: '=',
      0xbc: ',',
      0xbd: '-',
      0xbe: '.',
      0xbf: '/',
      0xc0: '`',
      0xdb: '[',
      0xdc: '\\',
      0xdd: ']',
      0xde: "'",
    }
    if (vkNames[code]) return vkNames[code]
  }
  return token
}

function domKeyToToken(event: KeyboardEvent): string | null {
  const { code, key } = event
  if (/^Key([A-Z])$/.test(code)) return code.slice(3)
  if (/^Digit([0-9])$/.test(code)) return code.slice(5)
  if (key.length === 1 && /^[a-z0-9]$/i.test(key)) return key.toUpperCase()
  const named: Record<string, string> = {
    Backspace: 'Backspace',
    Tab: 'Tab',
    Enter: 'Enter',
    NumpadEnter: 'Enter',
    ShiftLeft: 'Shift',
    ShiftRight: 'Shift',
    ControlLeft: 'Ctrl',
    ControlRight: 'Ctrl',
    AltLeft: 'Alt',
    AltRight: 'Alt',
    CapsLock: 'CapsLock',
    Space: 'Space',
    ArrowLeft: 'Left',
    ArrowUp: 'Up',
    ArrowRight: 'Right',
    ArrowDown: 'Down',
  }
  if (named[code]) return named[code]
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    return code
  }
  if (/^Numpad([0-9])$/.test(code)) {
    return 'Num' + code.slice(6)
  }
  const extraVk: Record<string, number> = {
    CapsLock: 0x14,
    PageUp: 0x21,
    PageDown: 0x22,
    End: 0x23,
    Home: 0x24,
    Insert: 0x2d,
    Delete: 0x2e,
    Semicolon: 0xba,
    Equal: 0xbb,
    Comma: 0xbc,
    Minus: 0xbd,
    Period: 0xbe,
    Slash: 0xbf,
    Backquote: 0xc0,
    BracketLeft: 0xdb,
    Backslash: 0xdc,
    BracketRight: 0xdd,
    Quote: 0xde,
  }
  if (extraVk[code] != null) {
    return '0x' + extraVk[code].toString(16).toUpperCase().padStart(2, '0')
  }
  return null
}

function mouseButtonToToken(button: number): string | null {
  switch (button) {
    case 0:
      return 'Mouse1'
    case 2:
      return 'Mouse2'
    case 1:
      return 'Mouse3'
    case 3:
      return 'Mouse4'
    case 4:
      return 'Mouse5'
    default:
      return null
  }
}

interface KeybindsTabContext {
  bindings: Bindings
  bindingsPath: string
  bindingsExists: boolean
  bindingsLoading: boolean
  bindingsError: string | undefined
  capturingBind: { action: string; index: number | null } | null
  lookKeysOpen: boolean
  /** Renders one settings field row by key (shared with the other tabs). */
  renderFieldByKey: (key: string) => string
}

function esc(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]!)
}

/** esc + translate: for interpolated HTML contexts. */
function tx(source: string, ...args: (string | number)[]): string {
  return esc(t(source, ...args))
}

function renderKeybindsTab(ctx: KeybindsTabContext): string {
  if (ctx.bindingsLoading && !ctx.bindings) {
    return `<div class="empty-state">${tx('Loading bindings.ini…')}</div>`
  }
  if (!ctx.bindings) {
    return `<div class="empty-state">${esc(ctx.bindingsError ? backendText(ctx.bindingsError) : t('Could not load bindings.ini.'))}
      <div style="margin-top:10px"><button type="button" class="btn sm" data-action="reload-bindings">${icons.refresh}<span>${tx('Retry')}</span></button></div>
    </div>`
  }
  const b = ctx.bindings
  const aimSliderPct = Math.max(0, Math.min(100, ((b.aimSensitivity - 0.0001) / (0.01 - 0.0001)) * 100))
  const stickSliderPct = Math.max(0, Math.min(100, ((b.sensitivity - 0.01) / (0.5 - 0.01)) * 100))

  const groupsHtml = keybindGroups
    .map(group => {
      const rowsHtml = group.actions
        .map(action => {
          const bound = b.keys[action.key] ?? []
          const isCapturingHere = ctx.capturingBind?.action === action.key
          const pillsHtml = bound
            .map((token, idx) => {
              if (isCapturingHere && ctx.capturingBind?.index === idx) {
                return `<span class="kb-capture-box">
                  <span class="kb-capture-prompt">${tx('Press key / mouse…')}</span>
                  <button type="button" class="btn sm ghost" data-kb-bind-esc="1" title="${tx('Bind Escape key')}">Esc</button>
                  <button type="button" class="btn sm ghost" data-kb-cancel="1">${tx('Cancel')}</button>
                </span>`
              }
              return `<span class="kb-pill">
                <button type="button" class="kb-pill-key" data-kb-capture="${esc(action.key)}" data-kb-index="${idx}" title="${tx('Click to rebind ({0})', token)}">${esc(formatKeyLabel(token))}</button>
                <button type="button" class="kb-pill-remove" data-kb-remove="${esc(action.key)}" data-kb-index="${idx}" aria-label="${tx('Remove {0} from {1}', token, t(action.label))}">${icons.close}</button>
              </span>`
            })
            .join('')

          const addCaptureHtml =
            isCapturingHere && ctx.capturingBind?.index === null
              ? `<span class="kb-capture-box">
                  <span class="kb-capture-prompt">${tx('Press key / mouse…')}</span>
                  <button type="button" class="btn sm ghost" data-kb-bind-esc="1" title="${tx('Bind Escape key')}">Esc</button>
                  <button type="button" class="btn sm ghost" data-kb-cancel="1">${tx('Cancel')}</button>
                </span>`
              : `<button type="button" class="kb-add-btn" data-kb-capture="${esc(action.key)}">${bound.length ? t('+ Add') : t('+ Bind')}</button>`

          return `
            <div class="setting-row">
              <div class="setting-info">
                <div class="setting-label-row">
                  <span class="setting-label">${tx(action.label)}</span>
                  <span class="kb-pad-tag">${tx(action.pad)}</span>
                </div>
                <p class="setting-desc">${tx(action.description)}</p>
              </div>
              <div class="setting-control-cell">
                <div class="kb-pills">${pillsHtml}${addCaptureHtml}</div>
              </div>
            </div>`
        })
        .join('')

      if (group.collapsible) {
        return `
          <details class="card adv-disclosure" id="kb-look-disclosure"${ctx.lookKeysOpen ? ' open' : ''}>
            <summary>
              <span class="card-head-left">
                <span class="card-title">${tx(group.title)}</span>
                <span class="card-subtitle">${tx('Hold Alt + mouse or use I/J/K/L for 360° minigames (hotwiring, lockpicking, fishing)')}</span>
              </span>
              <span class="chevron">${icons.chevron}</span>
            </summary>
            <div class="flat-rows inset">${rowsHtml}</div>
          </details>`
      }

      return `
        <div class="adv-section">
          <h3 class="adv-section-title">${tx(group.title)}</h3>
          <div class="flat-rows">${rowsHtml}</div>
        </div>`
    })
    .join('')

  return `
    <div class="kb-toolbar">
      <div class="kb-toolbar-meta">
        <span class="kb-toolbar-path" title="${esc(ctx.bindingsPath)}">${esc(ctx.bindingsPath || 'bindings.ini')}${ctx.bindingsExists ? '' : tx(' (will be created on edit)')}</span>
        <span class="kb-toolbar-hint">${tx('Click any binding to rebind with keyboard, mouse buttons (LMB–MB5), or scroll wheel. Esc cancels capture.')}</span>
      </div>
      <button type="button" class="btn sm ghost" data-action="reload-bindings" title="${tx('Reload bindings.ini from disk')}">
        ${icons.refresh}<span>${tx('Reload')}</span>
      </button>
    </div>

    <div class="callout">
      <div class="callout-body">
        <span class="callout-icon">${icons.info}</span>
        <span class="callout-text">${t('Choose Classic in the game’s controller settings to match these keys.')}</span>
      </div>
    </div>

    <div class="adv-section">
      <h3 class="adv-section-title">${tx('DualSense Controller')}</h3>
      <div class="flat-rows">${ctx.renderFieldByKey('dsTriggers')}${ctx.renderFieldByKey('dsTriggerStrength')}${ctx.renderFieldByKey('dsLightbar')}${ctx.renderFieldByKey('dsHaptics')}</div>
    </div>

    <div class="adv-section">
      <h3 class="adv-section-title">${tx('Mouse, Aim & Sprint')}</h3>
      <div class="flat-rows">
        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('Native 1:1 Mouse Aim')}</span></div>
            <p class="setting-desc">${tx('Hooks the game camera for raw 1:1 mouse input without stick acceleration.')}</p>
          </div>
          <div class="setting-control-cell">
            <label class="switch">
              <input type="checkbox" data-kb-bool="nativeAim"${b.nativeAim ? ' checked' : ''}>
              <span class="switch-track"></span>
            </label>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('1:1 Aim Sensitivity')}</span></div>
            <p class="setting-desc">${tx('Radians per mouse count when Native 1:1 Aim is enabled (default 0.0015).')}</p>
          </div>
          <div class="setting-control-cell">
            <div class="kb-sens-control">
              <input type="range" class="range" data-kb-range="aimSensitivity" min="0.0001" max="0.01" step="0.0001"
                value="${Math.min(0.01, Math.max(0.0001, b.aimSensitivity))}" style="--fill:${aimSliderPct}%">
              <input type="number" class="input num" data-kb-num="aimSensitivity" min="0.00005" max="0.05" step="0.0001"
                value="${b.aimSensitivity}">
            </div>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('Stick Look Sensitivity')}</span></div>
            <p class="setting-desc">${tx('Fallback right-stick deflection per pixel when Native Aim is off or in weapon wheel (default 0.135).')}</p>
          </div>
          <div class="setting-control-cell">
            <div class="kb-sens-control">
              <input type="range" class="range" data-kb-range="sensitivity" min="0.01" max="0.5" step="0.005"
                value="${Math.min(0.5, Math.max(0.01, b.sensitivity))}" style="--fill:${stickSliderPct}%">
              <input type="number" class="input num" data-kb-num="sensitivity" min="0.005" max="5" step="0.005"
                value="${b.sensitivity}">
            </div>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('Invert Y-Axis')}</span></div>
            <p class="setting-desc">${tx('Swaps vertical up and down look direction for 1:1 mouse aim.')}</p>
          </div>
          <div class="setting-control-cell">
            <label class="switch">
              <input type="checkbox" data-kb-bool="invertY"${b.invertY ? ' checked' : ''}>
              <span class="switch-track"></span>
            </label>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('Menu & Map Mouse Cursor')}</span></div>
            <p class="setting-desc">${tx('Enables hover selection, left/right click, wheel scroll, and map dragging with the mouse.')}</p>
          </div>
          <div class="setting-control-cell">
            <label class="switch">
              <input type="checkbox" data-kb-bool="menuMouse"${b.menuMouse ? ' checked' : ''}>
              <span class="switch-track"></span>
            </label>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('On-Screen Button Prompts')}</span></div>
            <p class="setting-desc">${tx('Shows PC keyboard key caps matching your bindings.ini, PlayStation symbols, or Xbox icons (applies on next launch).')}</p>
          </div>
          <div class="setting-control-cell">
            <div class="segmented" role="radiogroup" aria-label="${tx('Button Prompts')}">${promptStyleOptions
              .map(
                opt =>
                  `<button type="button" class="seg-btn" data-kb-prompts="${esc(opt.value)}" aria-pressed="${b.prompts === opt.value}">${tx(opt.label)}</button>`,
              )
              .join('')}</div>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('Native PC Actions')}</span></div>
            <p class="setting-desc">${tx('Use the game’s keyboard controls for driving and other actions.')}</p>
          </div>
          <div class="setting-control-cell">
            <label class="switch">
              <input type="checkbox" data-kb-bool="nativeActions"${b.nativeActions ? ' checked' : ''}>
              <span class="switch-track"></span>
            </label>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('Scroll-Wheel Weapon Switch')}</span></div>
            <p class="setting-desc">${tx('Scroll wheel cycles weapons on foot and items inside the Weapon Wheel (Map zoom and Menus unaffected).')}</p>
          </div>
          <div class="setting-control-cell">
            <label class="switch">
              <input type="checkbox" data-kb-bool="wheelWeaponSwitch"${b.wheelWeaponSwitch ? ' checked' : ''}>
              <span class="switch-track"></span>
            </label>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('Per-Seat Keyboard Driving & Aircraft')}</span></div>
            <p class="setting-desc">${tx('W/S gas & brake, Space handbrake (cars) / boat jump (boats) / Auto Drive (Cinematic), Q/E aircraft yaw. F5 toggles off live.')}</p>
          </div>
          <div class="setting-control-cell">
            <label class="switch">
              <input type="checkbox" data-kb-bool="keyboardDriving"${b.keyboardDriving ? ' checked' : ''}>
              <span class="switch-track"></span>
            </label>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('Vehicle Camera Auto-Center')}</span></div>
            <p class="setting-desc">${tx('Auto holds the camera free for 1.5s after mouse motion (GTA V PC feel). F8 cycles live in-game.')}</p>
          </div>
          <div class="setting-control-cell">
            <div class="segmented" role="radiogroup" aria-label="${tx('Vehicle Camera Auto-Center')}">${autoCenterOptions
              .map(
                opt =>
                  `<button type="button" class="seg-btn" data-kb-autocenter="${esc(opt.value)}" aria-pressed="${b.vehicleAutoCenter === opt.value}">${tx(opt.label)}</button>`,
              )
              .join('')}</div>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-info">
            <div class="setting-label-row"><span class="setting-label">${tx('Sprint Mode')}</span></div>
            <p class="setting-desc">${tx('Only used if you bind an extra Auto-Sprint key (Shift already sprints on Classic via A).')}</p>
          </div>
          <div class="setting-control-cell">
            <div class="segmented" role="radiogroup" aria-label="${tx('Sprint Mode')}">${sprintModeOptions
              .map(
                opt =>
                  `<button type="button" class="seg-btn" data-kb-sprint="${esc(opt.value)}" aria-pressed="${b.sprintMode === opt.value}">${tx(opt.label)}</button>`,
              )
              .join('')}</div>
          </div>
        </div>
      </div>
    </div>

    ${groupsHtml}`
}

export { formatKeyLabel, domKeyToToken, mouseButtonToToken, renderKeybindsTab }
export type { KeybindsTabContext }
