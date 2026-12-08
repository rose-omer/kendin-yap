# Simülasyon derleyicilerini araclar/ klasörüne kurar (Windows, ~460 MB indirme).
# Kurar: arduino-cli 1.6.0 + arduino:avr çekirdeği + kütüphaneler (Uno/Nano), Zig 0.17.1 (ESP32).
# Var olanı atlar; yeniden çalıştırmak güvenlidir.
# Kullanım (depo kökünde):  powershell -ExecutionPolicy Bypass -File scripts\araclari-kur.ps1

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$kok = Split-Path -Parent $PSScriptRoot
$araclar = Join-Path $kok 'araclar'
$gecici = Join-Path $araclar 'indir'
New-Item -ItemType Directory -Force $araclar, $gecici | Out-Null

function Indir-Ac([string]$adres, [string]$hedef) {
    $zip = Join-Path $gecici (Split-Path -Leaf $adres)
    if (-not (Test-Path $zip)) {
        Write-Host "İndiriliyor: $adres"
        Invoke-WebRequest -Uri $adres -OutFile $zip
    }
    $acik = Join-Path $gecici ([IO.Path]::GetFileNameWithoutExtension($zip))
    if (Test-Path $acik) { Remove-Item -Recurse -Force $acik }
    Expand-Archive -Path $zip -DestinationPath $acik
    # Zip tek klasör içeriyorsa onun içini al.
    $icerik = Get-ChildItem $acik
    if ($icerik.Count -eq 1 -and $icerik[0].PSIsContainer) { $acik = $icerik[0].FullName }
    New-Item -ItemType Directory -Force $hedef | Out-Null
    Copy-Item -Recurse -Force (Join-Path $acik '*') $hedef
}

# 1. arduino-cli
$cli = Join-Path $araclar 'arduino-cli\arduino-cli.exe'
if (-not (Test-Path $cli)) {
    Indir-Ac 'https://github.com/arduino/arduino-cli/releases/download/v1.6.0/arduino-cli_1.6.0_Windows_64bit.zip' (Join-Path $araclar 'arduino-cli')
}

# 2. Zig
$zig = Join-Path $araclar 'zig\zig.exe'
if (-not (Test-Path $zig)) {
    Indir-Ac 'https://ziglang.org/download/0.17.1/zig-x86_64-windows-0.17.1.zip' (Join-Path $araclar 'zig')
}

# 3. Arduino çekirdeği ve kütüphaneler (sunucu/derle.js ile aynı klasörler)
$env:ARDUINO_DIRECTORIES_DATA = Join-Path $araclar 'arduino15'
$env:ARDUINO_DIRECTORIES_DOWNLOADS = Join-Path $araclar 'arduino15\staging'
$env:ARDUINO_DIRECTORIES_USER = Join-Path $araclar 'sketchbook'
& $cli core update-index
& $cli core install arduino:avr
& $cli lib install Servo Stepper LiquidCrystal 'LiquidCrystal I2C' Keypad 'Adafruit NeoPixel' IRremote RTClib 'HX711 Arduino Library' 'DHT sensor library' 'Adafruit SSD1306' 'Adafruit MPU6050'
if ($LASTEXITCODE -ne 0) { throw 'Kütüphane kurulumu başarısız.' }

Write-Host ''
Write-Host "Kuruldu. arduino-cli: $(& $cli version)"
Write-Host "Zig: $(& $zig version)"
Write-Host 'Siteyi başlat: Başlat.cmd'
