---
name: External storage
group: system-interface-devices
kind: Flash drive
role: A removable drive that holds operating system images and can boot a machine.
specs:
  - 231 GiB
  - Ventoy on a 32 MB EFI partition
  - An exFAT data partition of 231.1 GiB
  - Plugs into the Wbacon 7-in-1 enclosure
order: 70
---

The drive carries a set of operating system images. A machine can boot from it
and choose an image, which saves writing a new installer for every test.
