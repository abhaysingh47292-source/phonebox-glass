Add-Type -AssemblyName System.Runtime.WindowsRuntime
$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}

try {
  [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime] | Out-Null
  $mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
  $sess = $mgr.GetCurrentSession()
  if (-not $sess) {
    Write-Output '{"active":false}'
    exit 0
  }
  $info = Await ($sess.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  $pb = $sess.GetPlaybackInfo()
  $tl = $sess.GetTimelineProperties()
  $artBase64 = $null
  if ($info.Thumbnail) {
    try {
      $stream = Await ($info.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
      $size = [int]$stream.Size
      if ($size -gt 0 -and $size -lt 524288) {
        $reader = [Windows.Storage.Streams.DataReader]::new($stream.GetInputStreamAt(0))
        $loaded = Await ($reader.LoadAsync($size)) ([uint32])
        $bytes = New-Object byte[] $loaded
        $reader.ReadBytes($bytes)
        $artBase64 = [Convert]::ToBase64String($bytes)
      }
    } catch {}
  }
  [ordered]@{
    active = $true
    app = $sess.SourceAppUserModelId
    title = $info.Title
    artist = $info.Artist
    album = $info.AlbumTitle
    status = $pb.PlaybackStatus.ToString()
    posSec = [math]::Max(0, [math]::Round($tl.Position.TotalSeconds))
    durSec = [math]::Max(0, [math]::Round($tl.EndTime.TotalSeconds))
    art = $artBase64
  } | ConvertTo-Json -Compress
} catch {
  Write-Output '{"active":false}'
}
