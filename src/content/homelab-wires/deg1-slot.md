---
name: DEG1 slot
kind: slot
from:
  device: graphics-card
  port: PCIe x16
to:
  device: deg1-dock
  port: PCIe x16 slot
carries: PCIe
order: 15
---

The card sits in the slot on the dock. There is no wire in this link. The card
plugs in, and the dock carries its lanes on to the mini PC over the Oculink
cable.
