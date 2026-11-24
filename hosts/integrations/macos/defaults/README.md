# macosDefaults

Sets macOS `defaults` and system hotkeys. Call it once per host.

```ts
import { macosDefaults } from "#hosts/integrations/macos/defaults.ts"

const defaults = await macosDefaults(h, {
  hotkeys: {
    showSpotlightSearch: { enabled: false },
  },
  NSGlobalDomain: {
    KeyRepeat: 2,
  },
  "com.apple.dock": {
    autohide: true,
  },
  currentHost: {
    "com.apple.screensaver": { idleTime: 0 },
  },
})

await h.run("Restart the Dock", "killall Dock", { after: [defaults] })
```

Most apps read their defaults when they launch, so restart an app to apply a change. Hotkeys don't need a restart. If a
changed hotkey doesn't take effect, log out and back in.

## Values

| Value                                   | Result                                              |
| --------------------------------------- | --------------------------------------------------- |
| Left out                                | What's stored is left alone                         |
| String, number, boolean, array, or data | Replaces what's stored                              |
| Dict                                    | Merges into the stored dict, using these same rules |
| `null`                                  | Removes the key (not allowed inside an array)       |

- **Types have to match.** A stored `1` isn't `true` or `"1"`. Check with `defaults read-type <domain> <key>`.
- **Binary data** is base64 wrapped in `data`, from `value.ts`.
- **To clear out part of a dict**, set each key you want gone to `null`.
- **Global settings** (`defaults read -g`) go under `NSGlobalDomain`.
- **Settings read with `defaults -currentHost`** go under `currentHost`. The plan warns about a key that's set only in
  the other place.
- **Sandboxed apps** work the same way, but can't have `currentHost` settings. Group containers aren't supported.

To find a setting's key, compare `defaults read` and `defaults -currentHost read` before and after changing it.

## Hotkeys

`hotkeys` sets the shortcuts in System Settings > Keyboard > Keyboard Shortcuts.

```ts
hotkeys: {
  showSpotlightSearch: { enabled: false },
  askSiriAboutActiveWindow: { enabled: true, shortcut: ["control", "option", "command", "`"] },
},
```

- **Names** are System Settings' English labels, and autocomplete lists them. `Slow` or `Prefs` at the end marks another
  version of the same hotkey.
- **Leave out `shortcut`** to keep the current one, which is macOS's default on a fresh Mac.
- **The plan shows a hotkey's ID**, like `263`. `hotkeys/ids.json` has the name for each one.

### Shortcuts

List any modifiers (`control`, `option`, `shift`, `command`) in any order, then one character. Use the character the key
types without Shift.

| Shortcut    | Write                       | Not                    |
| ----------- | --------------------------- | ---------------------- |
| Cmd-A       | `["command", "a"]`          | `["command", "A"]`     |
| Cmd-?       | `["shift", "command", "/"]` | `["command", "?"]`     |
| Cmd-Shift-3 | `["shift", "command", "3"]` | `["command", "#"]`     |
| Cmd-Space   | `["command", " "]`          | `["command", "space"]` |

A wrong character fails the plan, before anything changes.

- **Characters follow the host's keyboard layout.** `a` is the key that types `a` there. These examples are for a U.S.
  layout. On a French one, the `3` key types `"` without Shift, so Cmd-Shift-3 is `["shift", "command", '"']`.
- **Changing the layout shows as drift** for hotkeys with a `shortcut`, and the next apply updates them.
- **Arrows, function keys, and Escape aren't supported**, and characters from non-Latin layouts probably aren't either.

### Other hotkeys

Set a hotkey that `hotkeys` can't express by its ID. Set it in System Settings, then copy its entry from
`defaults read com.apple.symbolichotkeys`. If `hotkeys` sets the same one, `hotkeys` wins.

```ts
"com.apple.symbolichotkeys": {
  AppleSymbolicHotKeys: {
    "240": { enabled: true, value: { type: "standard", parameters: [65_535, 123, 8_650_752] } },
  },
},
```
