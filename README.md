# Daily Mass Readings for Omarchy

Daily Mass Readings adds a compact bar icon and keyboard-friendly dropdown for
the current readings from the United States Conference of Catholic Bishops
(USCCB). It keeps recently loaded readings and each reading's scroll position
locally, so they remain available when the feed is temporarily unavailable.

![Daily Mass Readings panel](preview.png)

## Install

Install directly from its published Git repository:

```sh
omarchy plugin add https://github.com/ic0d3-graves/dmr.git --enable
```

Or, for local development, copy or clone this repository to:

```text
~/.config/omarchy/plugins/ggraves.usccb-daily-readings
```

Then refresh discovery and enable it:

```sh
omarchy-shell shell rescanPlugins
omarchy plugin enable ggraves.usccb-daily-readings right
```

## Usage

- Left-click the book icon to open or close the readings.
- Middle-click it to refresh.
- In the panel, use arrow keys to scroll; `Enter` or `R` refreshes; `G`
  toggles Gospel-only mode; and `Esc` closes it.
- The previous/next buttons navigate the recent USCCB RSS items. The external
  link opens the canonical USCCB reading page.

The plugin checks the fixed HTTPS USCCB RSS feed at start-up and every 30
minutes. It never executes downloaded content; all feed text is bounded,
sanitized, and rendered as plain text.

## Dependencies

- Omarchy 4.5 or newer with `omarchy-shell`.
- `curl` for the HTTPS RSS request.
- `notify-send` (provided by `libnotify`) for the optional daily availability
  notification.
- Internet access to `https://bible.usccb.org/`.

## Remove

```sh
omarchy plugin remove ggraves.usccb-daily-readings --yes
rm -f ~/.local/state/omarchy/usccb-daily-readings.json
```

The second command is optional; it removes only the plugin's locally cached
readings and saved scroll positions.

## License and attribution

This plugin is MIT licensed. Reading content is provided by the USCCB RSS feed;
USCCB owns its content and trademarks.

### USCCB permission

On December 2, 2026, the USCCB Office of Biblical Apostolate, Licensing
approved the described use of the USCCB Daily Readings RSS feed in this free
desktop plugin, limited to displaying the daily readings RSS feed. This
permission applies to USCCB content; the MIT License applies only to this
plugin's source code.
