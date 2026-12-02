import QtQuick
import Quickshell
import Quickshell.Io
import "Model.js" as Model
import "ServiceLink.js" as ServiceLink

Item {
  id: root
  visible: false

  property var shell: null
  property var items: []
  property bool loading: false
  property string errorMessage: ""
  property string lastNotifiedKey: ""
  property var progressByReading: ({})

  readonly property string statePath: Quickshell.env("HOME") + "/.local/state/omarchy/usccb-daily-readings.json"
  readonly property var currentItem: items.length > 0 ? items[0] : null

  function refresh() {
    if (fetcher.running) return
    loading = true
    errorMessage = ""
    fetcher.command = ["curl", "-fsS", "--max-time", "15", "--max-filesize", "524288", Model.readingUrl()]
    fetcher.running = true
  }

  function loadState(raw) {
    try {
      var state = JSON.parse(String(raw || "{}"))
      var cached = Model.safeCachedItems(state.items)
      if (cached.length > 0) items = cached
      lastNotifiedKey = String(state.lastNotifiedKey || "").slice(0, 512)
      progressByReading = state.progressByReading && typeof state.progressByReading === "object" ? state.progressByReading : ({})
    } catch (error) {
      items = []
      lastNotifiedKey = ""
      progressByReading = ({})
    }
  }

  function saveState() {
    stateFile.setText(JSON.stringify({
      items: items,
      lastNotifiedKey: lastNotifiedKey,
      progressByReading: progressByReading
    }))
  }

  function progressFor(key) {
    var value = Number(progressByReading[String(key || "")])
    return isNaN(value) ? 0 : Math.max(0, Math.min(1, value))
  }

  function setProgress(key, value) {
    var safeKey = String(key || "")
    if (safeKey === "") return
    var next = {}
    for (var existing in progressByReading) next[existing] = progressByReading[existing]
    next[safeKey] = Math.max(0, Math.min(1, Number(value) || 0))
    progressByReading = next
    saveState()
  }

  function notifyFor(item) {
    if (!item || item.key === "" || item.key === lastNotifiedKey) return
    // The notification deliberately contains no network-supplied text.
    Quickshell.execDetached(["notify-send", "Daily Readings", "Today's USCCB readings are available."])
    lastNotifiedKey = item.key
    saveState()
  }

  FileView {
    id: stateFile
    path: root.statePath
    watchChanges: true
    atomicWrites: true
    printErrors: false
    onLoaded: root.loadState(text())
    onFileChanged: reload()
  }

  Process {
    id: fetcher
    stdout: StdioCollector {
      waitForEnd: true
      onStreamFinished: {
        var parsedItems = Model.feedItems(String(text || ""))
        if (parsedItems.length === 0) return
        root.items = parsedItems
        root.loading = false
        root.saveState()
        root.notifyFor(parsedItems[0])
      }
    }
    onExited: function(exitCode) {
      root.loading = false
      if (exitCode !== 0 && root.items.length === 0)
        root.errorMessage = "load-failed"
    }
  }

  Timer {
    interval: 1800000
    running: true
    repeat: true
    triggeredOnStart: true
    onTriggered: root.refresh()
  }

  Component.onCompleted: ServiceLink.register(root)
  Component.onDestruction: ServiceLink.unregister(root)
}
