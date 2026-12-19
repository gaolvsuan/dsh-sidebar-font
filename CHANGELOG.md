# Changelog

## 1.1.1

- Synchronize sidebar size across same-origin tabs and windows. Removing the
  setting restores 13px. Re-enabling the plugin reads the latest preference.
- Keep the controls usable when browser storage is unavailable.
- Skip document-wide sidebar searches for unrelated chat insertions and removals.

## 1.1.0

- Lower the minimum size and Compact preset to 10px in all three controls.
  The default stays at 13px and the maximum at 16px.

## 1.0.0

- Scale the whole sidebar instead of only its text: one zoom factor shrinks text,
  row heights, icon boxes and paddings by the same ratio, while the column keeps
  its own width and height.
- Add a size step to the sidebar's More menu: `− 13px +`, 11–16px, stored per
  browser and applied live.
