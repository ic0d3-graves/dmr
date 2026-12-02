import QtQuick
import qs.Commons as Commons
import qs.Ui as Ui
import "Model.js" as Model

Ui.Panel {
  id: root
  moduleName: "ggraves.usccb-daily-readings"
  Commons.Translations { id: strings; directory: Qt.resolvedUrl("i18n") }

  property var anchorItem: null
  property var hostWidget: null
  property var service: null
  property int selectedIndex: 0
  property bool gospelOnly: false
  property bool restoringProgress: false
  readonly property var barIdentity: hostWidget || root
  readonly property color foreground: bar ? bar.foreground : Commons.Color.foreground
  readonly property string fontFamily: bar ? bar.fontFamily : Commons.Style.font.family
  readonly property var locale: Qt.locale(Commons.I18n.formatLocale)
  readonly property string loadingLabel: strings.t("loading")
  readonly property var feedItems: service && service.items ? service.items : []
  readonly property var selectedItem: selectedIndex >= 0 && selectedIndex < feedItems.length ? feedItems[selectedIndex] : null
  readonly property var allSections: selectedItem && selectedItem.sections ? selectedItem.sections : []
  readonly property var visibleSections: gospelOnly ? allSections.filter(function(s) { return s.heading === "Gospel" }) : allSections
  readonly property bool loading: service ? service.loading : true
  readonly property string loadError: service && service.errorMessage !== "" ? strings.t("loadError") : ""
  readonly property string displayDate: selectedItem ? formattedDate(selectedItem.published) : ""
  readonly property real savedProgress: service && selectedItem ? service.progressFor(selectedItem.key) : 0

  function formattedDate(value) {
    var date = new Date(String(value || ""))
    return isNaN(date.getTime()) ? "" : date.toLocaleDateString(locale, Locale.LongFormat)
  }
  function select(delta) {
    var next = selectedIndex + delta
    if (next < 0 || next >= feedItems.length) return
    saveProgress(); selectedIndex = next; gospelOnly = false; restoreProgress()
  }
  function saveProgress() {
    var view = panel.loadedContent ? panel.loadedContent.scrollView : null
    if (!service || !selectedItem || !view || view.contentHeight <= view.height) return
    service.setProgress(selectedItem.key, view.contentY / Math.max(1, view.contentHeight - view.height))
  }
  function restoreProgress() {
    restoringProgress = true
    Qt.callLater(function() {
      var view = panel.loadedContent ? panel.loadedContent.scrollView : null
      if (!view) { root.restoringProgress = false; return }
      var maximum = Math.max(0, view.contentHeight - view.height)
      view.contentY = maximum * root.savedProgress
      root.restoringProgress = false
    })
  }
  function openSource() {
    if (selectedItem && Model.safeUsccbLink(selectedItem.link) !== "") Qt.openUrlExternally(selectedItem.link)
  }
  function open() { root.controller.show(); if (service && service.refresh) service.refresh(); restoreProgress() }
  function close() { saveProgress(); root.controller.hide() }
  function toggle() { if (root.opened) root.close(); else root.open() }
  function closeForPopoutSwitch() { root.close() }
  onFeedItemsChanged: { if (selectedIndex >= feedItems.length) selectedIndex = 0; restoreProgress() }

  Timer { id: progressSave; interval: 750; onTriggered: root.saveProgress() }

  Ui.KeyboardPanel {
    id: panel
    anchorItem: root.anchorItem
    owner: root.barIdentity
    bar: root.bar
    open: root.opened
    centerOnBar: false
    contentWidth: panel.fittedContentWidth(Commons.Style.space(600))
    contentHeight: panel.fittedContentHeight(Commons.Style.space(720))
    focusTarget: panel.loadedContent

    content: Ui.PanelKeyCatcher {
      property alias scrollView: scroll
      implicitHeight: Commons.Style.space(720)
      anchors.fill: parent
      Component.onCompleted: root.restoreProgress()
      onCloseRequested: root.close()
      onReturnRequested: { if (root.service && root.service.refresh) root.service.refresh() }
      onTextKey: function(text) {
        if (text === "r" && root.service) root.service.refresh()
        else if (text === "g") { root.saveProgress(); root.gospelOnly = !root.gospelOnly; root.restoreProgress() }
      }
      onMoveRequested: function(dx, dy) {
        scroll.contentY = Math.max(0, Math.min(Math.max(0, scroll.contentHeight - scroll.height), scroll.contentY + dy * Commons.Style.space(80)))
      }

      Flickable {
        id: scroll
        anchors.fill: parent
        anchors.margins: Commons.Style.space(16)
        contentWidth: width
        contentHeight: content.implicitHeight
        clip: true
        boundsBehavior: Flickable.StopAtBounds
        onContentYChanged: if (!root.restoringProgress) progressSave.restart()

        Column {
          id: content
          width: scroll.width
          spacing: Commons.Style.space(10)

          Rectangle {
            width: parent.width
            height: hero.implicitHeight + Commons.Style.space(28)
            radius: Commons.Style.cornerRadius
            color: Qt.rgba(root.foreground.r, root.foreground.g, root.foreground.b, 0.06)
            border.width: 1
            border.color: Qt.rgba(root.foreground.r, root.foreground.g, root.foreground.b, 0.12)
            Row {
              id: hero
              x: Commons.Style.space(16); y: Commons.Style.space(14)
              width: parent.width - Commons.Style.space(32)
              spacing: Commons.Style.space(14)
              Rectangle {
                width: Commons.Style.space(42); height: width; radius: width / 2
                color: Qt.rgba(Commons.Color.accent.r, Commons.Color.accent.g, Commons.Color.accent.b, 0.18)
                anchors.verticalCenter: parent.verticalCenter
                Text { anchors.centerIn: parent; textFormat: Text.PlainText; text: "\uf02d"; color: Commons.Color.accent; font.family: root.fontFamily; font.pixelSize: Commons.Style.font.display }
              }
              Column {
                width: parent.width - Commons.Style.space(56); spacing: Commons.Style.space(2)
                Text { width: parent.width; textFormat: Text.PlainText; text: root.selectedItem ? root.selectedItem.title : strings.t("title"); color: root.foreground; font.family: root.fontFamily; font.pixelSize: Commons.Style.font.subtitle; font.bold: true; elide: Text.ElideRight }
                Text { textFormat: Text.PlainText; text: root.displayDate; color: Qt.rgba(root.foreground.r, root.foreground.g, root.foreground.b, 0.62); font.family: root.fontFamily; font.pixelSize: Commons.Style.font.bodySmall; font.bold: true; font.letterSpacing: 1.1 }
              }
            }
          }

          Row {
            width: parent.width; spacing: Commons.Style.space(8)
            Ui.Button { width: Commons.Style.space(34); height: Commons.Style.space(30); text: "\uf053"; enabled: root.selectedIndex < root.feedItems.length - 1; tooltipText: strings.t("previous"); onClicked: root.select(1) }
            Ui.Button { width: Commons.Style.space(34); height: Commons.Style.space(30); text: "\uf054"; enabled: root.selectedIndex > 0; tooltipText: strings.t("next"); onClicked: root.select(-1) }
            Ui.Button { height: Commons.Style.space(30); text: root.gospelOnly ? strings.t("showAll") : strings.t("gospelOnly"); selected: root.gospelOnly; tooltipText: strings.t("gospelShortcut"); onClicked: { root.saveProgress(); root.gospelOnly = !root.gospelOnly; root.restoreProgress() } }
            Ui.Button { width: Commons.Style.space(34); height: Commons.Style.space(30); text: "\uf08e"; enabled: root.selectedItem !== null; tooltipText: strings.t("openSource"); onClicked: root.openSource() }
          }

          Rectangle {
            visible: root.selectedItem !== null
            width: parent.width; height: Commons.Style.space(3); radius: height / 2
            color: Qt.rgba(root.foreground.r, root.foreground.g, root.foreground.b, 0.10)
            Rectangle { width: parent.width * root.savedProgress; height: parent.height; radius: height / 2; color: Commons.Color.accent }
          }

          Text {
            visible: root.visibleSections.length === 0
            width: parent.width; textFormat: Text.PlainText
            text: root.loading ? strings.t("loading") : root.loadError
            color: Qt.rgba(root.foreground.r, root.foreground.g, root.foreground.b, 0.72)
            font.family: root.fontFamily; font.pixelSize: Commons.Style.font.body; wrapMode: Text.Wrap
          }

          Repeater {
            model: root.visibleSections
            delegate: Rectangle {
              required property var modelData
              width: content.width; height: sectionContent.implicitHeight + Commons.Style.space(24); radius: Commons.Style.cornerRadius
              color: Qt.rgba(root.foreground.r, root.foreground.g, root.foreground.b, 0.035)
              border.width: 1; border.color: Qt.rgba(root.foreground.r, root.foreground.g, root.foreground.b, 0.10)
              Rectangle { width: Commons.Style.space(3); height: parent.height - Commons.Style.space(24); x: Commons.Style.space(12); y: Commons.Style.space(12); radius: width / 2; color: Commons.Color.accent }
              Column {
                id: sectionContent
                x: Commons.Style.space(26); y: Commons.Style.space(12); width: parent.width - Commons.Style.space(42); spacing: Commons.Style.space(8)
                Text { width: parent.width; textFormat: Text.PlainText; text: modelData.heading.toUpperCase(); color: Commons.Color.accent; font.family: root.fontFamily; font.pixelSize: Commons.Style.font.bodySmall; font.bold: true; font.letterSpacing: 1.2 }
                Text { visible: modelData.citation !== ""; width: parent.width; textFormat: Text.PlainText; text: modelData.citation; color: Qt.rgba(root.foreground.r, root.foreground.g, root.foreground.b, 0.62); font.family: root.fontFamily; font.pixelSize: Commons.Style.font.bodySmall }
                Text { width: parent.width; textFormat: Text.PlainText; text: modelData.text; color: root.foreground; font.family: root.fontFamily; font.pixelSize: Commons.Style.font.body; wrapMode: Text.Wrap; lineHeight: 1.4 }
              }
            }
          }

          Text { visible: root.visibleSections.length > 0; width: parent.width; textFormat: Text.PlainText; text: strings.t("sourceHint"); color: Qt.rgba(root.foreground.r, root.foreground.g, root.foreground.b, 0.52); font.family: root.fontFamily; font.pixelSize: Commons.Style.font.bodySmall; wrapMode: Text.Wrap }
        }
      }
    }
  }
}
