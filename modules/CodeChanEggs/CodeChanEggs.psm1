$script:Gate = $env:CODECHAN_EGGS_GATE
if (![IO.Directory]::Exists($script:Gate) -or $env:TERM_PROGRAM -ne 'vscode') { return }

$script:GateBin = [IO.Path]::Combine($script:Gate, 'bin')
$script:PathCmp = if ($IsWindows -or $PSVersionTable.PSEdition -eq 'Desktop') {
    [StringComparison]::OrdinalIgnoreCase
} else {
    [StringComparison]::Ordinal
}

$hasConflict = {
    param([string]$Name)
    # Check loaded aliases, functions, filters, and cmdlets without auto-loading modules.
    $imported = Get-Command -ListImported -Name $Name -CommandType Alias,Function,Filter,Cmdlet -ErrorAction SilentlyContinue | Where-Object {
        !$_.Module -or $_.Module.Path -ne $PSCommandPath
    }
    if ($imported) { return $true }
    # Check PATH scripts and executables without touching PSModulePath.
    $external = Get-Command -Name $Name -CommandType Application,ExternalScript -ErrorAction SilentlyContinue | Where-Object {
        $src = $_.Source
        if (!$src) { return $true }
        $dir = [IO.Path]::GetDirectoryName($src)
        return !$dir -or !$dir.Equals($script:GateBin, $script:PathCmp)
    }
    return [bool]$external
}

$allowSwarm = !(& $hasConflict 'swarm')
$allowImpress = !(& $hasConflict 'impress')
if (!$allowSwarm -and !$allowImpress) { return }

function Format-CodeChanSwarm([int]$Width) {
    $esc = [char]27
    $faces = @('^o^','^w^','>w<','o.o','^u^')
    $rows = @('   /\_/\   ', '  ( {0} )  ', ' /|  <3 |\ ', '  (_/ \_)  ')
    if ($Width -lt 12) { $rows = @('/\_/\','({0})',' /|\ ',' / \ ') }
    $cell = $rows[0].Length + 2
    $cols = [Math]::Max(1,[Math]::Min(10,[int][Math]::Floor(($Width + 1) / $cell)))
    # Balance groups so a single mascot never trails a nearly full row.
    $groups = [int][Math]::Ceiling(10 / $cols)
    for ($first=0; $first -lt 10; $groups--) {
        $cols = [int][Math]::Ceiling((10 - $first) / $groups)
        foreach ($row in $rows) {
            $cells = for ($i=$first; $i -lt [Math]::Min(10,$first+$cols); $i++) {
                $art = $row -f $faces[$i % $faces.Count]
                "$esc[$(91 + $i % 6)m$art$esc[0m"
            }
            $cells -join '  '
        }
        $first += $cols
    }
}

function Test-CodeChanThird {
    $pipe = $null
    try {
        $name = if ($IsWindows -or $PSVersionTable.PSEdition -eq 'Desktop') { [IO.Path]::GetFileName($script:Gate) + '-' + $PID }
                else { [IO.Path]::Combine($script:Gate, [string]$PID) }
        $pipe = [IO.Pipes.NamedPipeClientStream]::new('.', $name, [IO.Pipes.PipeDirection]::In,
            [IO.Pipes.PipeOptions]::Asynchronous, [Security.Principal.TokenImpersonationLevel]::Anonymous)
        $pipe.Connect(450)
        $byte = [byte[]]::new(1)
        $read = $pipe.ReadAsync($byte,0,1)
        return ($read.Wait(250) -and $read.Result -eq 1 -and $byte[0] -eq 49)
    } catch { return $false }
    finally { if ($pipe) { $pipe.Dispose() } }
}

function Format-CodeChanFamily([int]$Width) {
    $esc = [char]27
    $room = $Width - 1
    $faces = @('^o^','^w^','>w<','o.o','^u^','-w-','UwU','^.^','*o*')
    $colors = @(210,215,221,119,86,81,111,177,213)
    $cols = if ($room -ge 53) { 9 } elseif ($room -ge 17) { 3 } else { 1 }
    $gap = ' ' * [Math]::Min(3, [Math]::Max(1,[int][Math]::Floor(($room-45)/8)))
    $span = 5*$cols + ($cols-1)*$gap.Length
    $pad = ' ' * [Math]::Floor(($room-$span)/2)
    $kittens = for ($i=0; $i -lt 9; $i+=$cols) {
        foreach ($pattern in '/\_/\','({0})') {
            $cells = for ($j=$i; $j -lt $i+$cols; $j++) {
                $art = $pattern -f $faces[$j]
                "$esc[38;5;$($colors[$j])m$art$esc[0m"
            }
            $pad + ($cells -join $gap)
        }
    }
    $queen = @(
        '♛'
        '/\             /\'
        '/  \___________/  \'
        '/                   \'
        '|    ◕         ◕    |'
        '|         ω         |'
        '\      \_____/      /'
        '\_________________/'
        '/|                 |\'
        '/ |        ♥        | \'
        '|_________________|'
        '(_____/   \_____)'
    )
    if ($room -lt 23) { $queen = @('♛','/\     /\','/  \___/  \','| ◕  ω  ◕ |','\_________/','/|   ♥   |\','(_/   \_)') }
    if ($room -lt 11) { $queen = @('♛','/\_/\','(◕ω◕)','/|*|\','(_|_)') }
    # Some Windows console encodings replace these glyphs with '?' or controls.
    $encoding = [Console]::OutputEncoding
    $symbols = '♛◕ω♥'
    if ($encoding.GetString($encoding.GetBytes($symbols)) -cne $symbols) {
        $queen[0] = '\^v^/'
        for ($i=1; $i -lt $queen.Count; $i++) {
            $queen[$i] = $queen[$i].Replace('◕','@').Replace('ω','w').Replace(' ♥','<3')
        }
    }
    $pink = @(220,218,217,211,211,205,205,199,207,171,141,135)
    $mother = for ($i=0; $i -lt $queen.Count; $i++) {
        $pad = ' ' * [Math]::Floor(($room-$queen[$i].Length)/2)
        "$pad$esc[38;5;$($pink[$i])m$($queen[$i])$esc[0m"
    }
    $caption = 'You summoned our mother.'
    $lines = if ($room -ge $caption.Length) { $caption }
             elseif ($room -ge 12) { 'You summoned'; 'our mother.' }
             else { [regex]::Matches($caption,".{1,$room}").Value }
    $message = foreach ($line in $lines) {
        $pad = ' ' * [Math]::Floor(($room-$line.Length)/2)
        "$pad$esc[1;38;5;212m$line$esc[0m"
    }
    [pscustomobject]@{ Kittens=$kittens; Mother=$mother; Caption=$message }
}

$exported = [System.Collections.Generic.List[string]]::new()

if ($allowSwarm) {
    function swarm {
        if ($MyInvocation.Line -cne 'swarm it' -or $args.Count -ne 1 -or $args[0] -cne 'it' -or
            ![IO.Directory]::Exists($script:Gate)) {
            $global:LASTEXITCODE = 127
            $ex = [System.Management.Automation.CommandNotFoundException]::new(
                "The term 'swarm' is not recognized as the name of a cmdlet, function, script file, or operable program."
            )
            throw ([System.Management.Automation.ErrorRecord]::new(
                $ex,
                'CommandNotFoundException',
                [System.Management.Automation.ErrorCategory]::ObjectNotFound,
                'swarm'
            ))
        }
        $width = [Console]::WindowWidth
        if ($width -lt 6) { return }
        if (Test-CodeChanThird) {
            $scene = Format-CodeChanFamily $width
            [Console]::WriteLine($scene.Kittens -join [Environment]::NewLine)
            [Threading.Thread]::Sleep(500)
            if (![IO.Directory]::Exists($script:Gate)) { return }
            [Console]::WriteLine($scene.Mother -join [Environment]::NewLine)
            [Console]::WriteLine($scene.Caption -join [Environment]::NewLine)
            return
        }
        [Console]::WriteLine((Format-CodeChanSwarm $width) -join [Environment]::NewLine)
    }
    $exported.Add('swarm') | Out-Null
}

if ($allowImpress) {
    function impress {
        # Shell Integration validates the exact command after successful completion.
        if ($MyInvocation.Line -cne 'impress me' -or $args.Count -ne 1 -or $args[0] -cne 'me' -or
            ![IO.Directory]::Exists($script:Gate)) {
            $global:LASTEXITCODE = 127
            $ex = [System.Management.Automation.CommandNotFoundException]::new(
                "The term 'impress' is not recognized as the name of a cmdlet, function, script file, or operable program."
            )
            throw ([System.Management.Automation.ErrorRecord]::new(
                $ex,
                'CommandNotFoundException',
                [System.Management.Automation.ErrorCategory]::ObjectNotFound,
                'impress'
            ))
        }
    }
    $exported.Add('impress') | Out-Null
}

Export-ModuleMember -Function $exported.ToArray()
