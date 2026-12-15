---
name: PCIe Slot
kind: slot
from:
  device: graphics-card
  port: PCIe x16 edge connector
to:
  device: deg1-dock
  port: PCIe x16 slot
carries: PCIe
order: 15
---

The card plugs into the slot on the dock, and the dock carries its lanes to the
mini PC over the OCuLink cable.
