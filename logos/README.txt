AK LOGO AND ICON PACKAGE
========================

This replaces the earlier package. The logo is now a joined monogram: a
slanted A set in code, whose vertical right leg is also the stem of the K.

WHAT IS IN HERE

logo/svg    The logo as vector files. Use these wherever you can.
logo/png    The same logo as PNG at 512, 1024 and 2048 pixels wide.
icon/svg    Square icons as vector files.
icon/png    Square icons as PNG, from 1024 down to 16 pixels.
icon/favicon.ico   Multi-size favicon (16, 32, 48, 64).

LOGO VERSIONS

ak-logo-dark     Off-white with blue keywords. For dark backgrounds.
ak-logo-light    Near-black with blue keywords. For light backgrounds.
ak-logo-white    One color, no blue. For dark or photographic backgrounds.
ak-logo-black    One color, no blue. For light backgrounds and print.

Files without "background" in the name are transparent. The openings in
the K (inside the chips, vias and resistors) are real holes, so the logo
can sit on any color.

Files with "background" include the matching background color and padding.

ICON VERSIONS

ak-icon-dark, ak-icon-light
    The full logo centered in a square. Use at 180 pixels and larger
    (app icons, avatars, profile images).

ak-mark-dark, ak-mark-light, favicon.svg, favicon.ico
    A simplified solid version: a slanted A, a diamond for the chip and
    two strokes for the K's arms. Use at 64 pixels and smaller, where the
    full logo is too fine to read.

Square icons have square corners. Most platforms round them for you.
favicon.svg has rounded corners built in.

COLORS

Dark background      #0D1117
Light background     #FFFFFF
Main color on dark   #E6EDF3
Main color on light  #0D1117
Keywords on dark     #58B7FF
Keywords on light    #0969DA
Space dots           #55606E on dark, #8C959F on light

Only the Go keywords (func, var, if, return) are blue. Everything else,
including the whole K, is the main color.

THE A

The A is one Go method, read left to right and top to bottom. The small
dots mark the spaces.

func(a*Austin)Reconcile(ctx context.Context,req ctrl.Request)(ctrl.Result,error){log:=log.FromContext(ctx);var idea Idea;if err:=a.Get(ctx,req.NamespacedName,&idea);err!=nil{return ctrl.Result{},client.IgnoreNotFound(err)};if idea.Status.Built{return ctrl.Result{},nil};log.Info("building","idea",idea.Name);if err:=a.Build(ctx,&idea);err!=nil{return ctrl.Result{},err};idea.Status.Built=true;return ctrl.Result{},a.Status().Update(ctx,&idea)}

It has not been compiled.

THE K

The stem is the A's right leg. The arms are a circuit around an ESP32,
drawn as the diamond where they meet:
  Upper arm   A five-line SPI bus to a 2.4 GHz radio, then a meander
              antenna.
  Lower arm   A four-line I2C bus (ground, clock, 3.3 V, data) with two
              pull-up resistors, an EEPROM and a four-pin probe header.

TYPE

The code is set in JetBrains Mono Medium (SIL Open Font License). In the
SVG files the characters are converted to outlines, so no font needs to be
installed.
