# The mention hook sends no groom run for an issue that is already claimed

## Overview

The hook sends a groom run for every opened issue without reading it again. Sessions claim an issue within a second of filing it, so most of those runs only find the claim. The hook reads the issue first and sends nothing for one that needs no groom.

## Success criteria

The issue's `Done means`, 1 to 5.
