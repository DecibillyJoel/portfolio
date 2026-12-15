---
name: PCIe power cable
from:
  device: power-supply
  port: PCIe power cable
to:
  device: graphics-card
  port: 8-pin power socket
carries: DC power
order: 90
---

The card takes its own cable from the power supply, because the dock supplies
the slot and not the card.
