AK LOGO AND ICON PACKAGE
========================

WHAT IS IN HERE

logo/svg    The full AK logo as vector files. Use these wherever you can.
logo/png    The same logo as PNG at 512, 1024 and 2048 pixels wide.
icon/svg    Square icons as vector files.
icon/png    Square icons as PNG, from 1024 down to 16 pixels.
icon/favicon.ico   Multi-size favicon (16, 32, 48, 64).

LOGO VERSIONS

ak-logo-ice-dark     Primary. Off-white K, blue code. For dark backgrounds.
ak-logo-ice-light    Primary. Near-black K, blue code. For light backgrounds.
ak-logo-white        One color. For dark or photographic backgrounds.
ak-logo-black        One color. For light backgrounds and print.

Files without "background" in the name are transparent. The small openings
in the K (via centers, pin dots, LED lenses) are real holes, so the logo can
sit on any color.

Files with "background" include the matching background color and some
padding around the logo.

ICON VERSIONS

ak-icon-dark, ak-icon-light
    The full AK logo centered in a square. Use at 180 pixels and larger
    (app icons, avatars, social profile images).

ak-mark-dark, ak-mark-light, favicon.svg, favicon.ico
    A simplified K: the chip as a diamond with four strokes. Use at 64
    pixels and smaller, where the full logo is too detailed to read.

Square icons have square corners. Most platforms round the corners for you.
favicon.svg has rounded corners built in.

COLORS (ICE PALETTE)

Dark background      #0D1117
Light background     #FFFFFF
K on dark            #E6EDF3
K on light           #0D1117

Code on dark:   keywords #58B7FF, types #8FCBFF, fields and constants #4C8DF6,
                string #BBD9F5, function names #FFFFFF, identifiers #E6EDF3,
                punctuation #8B98A9
Code on light:  keywords #0969DA, types #0550AE, fields and constants #1F6FEB,
                string #3B5B8C, function names #0D1117, identifiers #24292F,
                punctuation #57606A
LED pixels:     #58B7FF and #4C8DF6 on dark, #58B7FF and #8FCBFF on light

THE A

The A is one Go method, read left to right and top to bottom. The small dots
mark the spaces.

func(a*Austin)Reconcile(ctx context.Context,req ctrl.Request)(ctrl.Result,error){log.FromContext(ctx).Info("building");if err:=a.Build(ctx);err!=nil{return ctrl.Result{},err};return ctrl.Result{Requeue:true},nil}

THE K

An ESP32 (the diamond) with four subsystems that form the letter:
  Upper arm      SPI bus to a 2.4 GHz radio, then a meander antenna.
  Lower arm      I2C bus with two pull-up resistors, an EEPROM and a
                 four-pin probe header.
  Top of stem    WS2812B LED strip: data through a series resistor,
                 power rails on vias, two pixels.
  Bottom of stem USB connector, USB-serial bridge on the data lines,
                 and a regulator with a ground via on the power line.

TYPE

The code is set in JetBrains Mono ExtraBold (SIL Open Font License). In the
SVG files the characters are converted to outlines, so no font needs to be
installed.
