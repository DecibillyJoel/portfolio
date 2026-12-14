---
name: External storage
group: system-interface-devices
kind: Flash drive
role: A boot drive that holds operating system images.
model: SanDisk Ultra USB 3.0 256 GB
link: https://www.sandisk.com/products/usb-flash-drives/sandisk-ultra-usb-3-0
specs:
  - 256 GB
  - USB Type-A, USB 3.0
  - Up to 130 MB/s sequential read
  - Ventoy on a 32 MB EFI partition
  - An exFAT data partition
order: 70
---

The drive carries a set of operating system images. A machine can boot from it
and choose an image, which saves writing a new installer for every test.
