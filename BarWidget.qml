import QtQuick
import qs.Commons as Commons
import qs.Ui as Ui
import "ServiceLink.js" as ServiceLink

Ui.BarWidget {
  id: root
  moduleName: "ggraves.usccb-daily-readings"
  settings: null

  // The shell gives a widget a facade scoped to this plugin. A replacement
  // bar may not provide a service facade, so use the local link once the
  // independently loaded service registers itself.
  property var linkedService: ServiceLink.current()
  readonly property var service: (bar && bar.shell
    && typeof bar.shell.serviceFor === "function" ? bar.shell.serviceFor(moduleName) : null)
    || linkedService
  readonly property bool underFullscreen: bar ? bar.underFullscreen === true : false
  readonly property string loadingTooltip: strings.t("loading")
  // A bar slot is square on left/right bars. Keeping this separate from the
  // horizontal status-slot token makes the icon and the open-panel mark fit
  // either orientation, while fixedEdge remains the host's growth contract.
  readonly property int iconSlotSize: root.vertical
    ? Math.max(Commons.Style.space(16), root.barSize)
    : Commons.Style.bar.statusSlot
  readonly property bool fixedAtStart: root.fixedEdge === "start"
  readonly property real panelIndicatorExtent: Math.max(
    Commons.Style.space(10), Math.round(root.iconSlotSize * 0.55))
  readonly property real openPanelIndicatorWidth: root.vertical
    ? root.panelIndicatorExtent : button.implicitWidth
  readonly property real openPanelIndicatorHeight: root.vertical
    ? button.implicitHeight : root.panelIndicatorExtent

  Commons.Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  function injectPanel() {
    var target = panelLoader.item
    if (!target) return
    if ("bar" in target) target.bar = root.bar
    if ("settings" in target) target.settings = root.settings
    if ("anchorItem" in target) target.anchorItem = button
    if ("hostWidget" in target) target.hostWidget = root
    if ("service" in target) target.service = root.service
  }

  function followServiceLink() { linkedService = ServiceLink.current() }

  // Set the panel's initial properties atomically. This keeps it from
  // evaluating service bindings before lazy service creation finishes.
  function loadPanel() {
    if (!service) panelLoader.source = ""
    else if (panelLoader.item) injectPanel()
    else panelLoader.setSource(Qt.resolvedUrl("Panel.qml"), { service: service })
  }

  readonly property bool opened: panelLoader.item ? panelLoader.item.opened === true : false
  readonly property bool popoutSwitchClosing: panelLoader.item ? panelLoader.item.popoutSwitchClosing === true : false

  function open() { if (panelLoader.item) panelLoader.item.open() }
  function close() { if (panelLoader.item) panelLoader.item.close() }
  function togglePanel() { if (panelLoader.item) panelLoader.item.toggle() }
  function refresh() { if (service && typeof service.refresh === "function") service.refresh() }
  function closeForPopoutSwitch() { if (panelLoader.item) panelLoader.item.closeForPopoutSwitch() }

  implicitWidth: button.implicitWidth
  implicitHeight: button.implicitHeight

  onBarChanged: injectPanel()
  onSettingsChanged: injectPanel()
  onServiceChanged: loadPanel()
  Component.onCompleted: {
    ServiceLink.subscribe(followServiceLink)
    loadPanel()
  }
  Component.onDestruction: ServiceLink.unsubscribe(followServiceLink)

  Loader {
    id: panelLoader
    visible: false
    onLoaded: {
      root.injectPanel()
      Qt.callLater(root.injectPanel)
    }
  }

  Ui.BarIconButton {
    id: button
    anchors.fill: parent
    bar: root.bar
    text: "\uf02d"
    slotSize: root.iconSlotSize
    tooltipText: panelLoader.item && panelLoader.item.loading
      ? panelLoader.item.loadingLabel
      : strings.t("tooltip")
    enabled: !root.underFullscreen
    onPressed: function(button) {
      if (button === Qt.MiddleButton) root.refresh()
      else root.togglePanel()
    }
  }
}
