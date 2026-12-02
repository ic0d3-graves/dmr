.pragma library

// Services and bar widgets load independently. This local link lets widgets
// on bars without a service-capable facade follow their own service without
// reaching into the host shell.
var registered = null
var listeners = []

function notify() {
  listeners.forEach(function(listener) { listener() })
}

function register(service) {
  registered = service
  notify()
}

function unregister(service) {
  if (registered !== service) return
  registered = null
  notify()
}

function current() {
  return registered
}

function subscribe(listener) {
  listeners.push(listener)
}

function unsubscribe(listener) {
  var index = listeners.indexOf(listener)
  if (index !== -1) listeners.splice(index, 1)
}
