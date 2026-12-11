import UIKit
import Capacitor

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(ELM327Plugin())
        bridge?.registerPluginInstance(ELM327BluetoothPlugin())
    }
}
