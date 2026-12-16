' 勧誘ノート: Excelの名簿を、Googleスプレッドシートの「名簿」シートに送るマクロ(Windows の Excel 用)
' - 開いているシートの「氏名」の列がある表を送る
' - 同じ氏名の人は書き換え、スプレッドシートにいない人は足す(スプレッドシートにだけいる人は消さない)
' - 送ったあと「すべて更新」で、Excelも最新(新しく届いた申込も入る)にする
' 内容は Excel から Google に直接送られ、ほかには送られない
Const GAS_URL As String = "__URL__"
Const GAS_KEY As String = "__KEY__"

Sub スプレッドシートへ送る()
    Dim rg As Range, r As Long, c As Long, cellTxt As String, rowTxt As String, v As Variant
    Set rg = ActiveSheet.UsedRange
    For r = 1 To rg.Rows.Count
        cellTxt = ""
        For c = 1 To rg.Columns.Count
            v = rg.Cells(r, c).Value
            If IsError(v) Then v = ""
            If c > 1 Then cellTxt = cellTxt & ","
            cellTxt = cellTxt & J(CStr(v))
        Next c
        If r > 1 Then rowTxt = rowTxt & ","
        rowTxt = rowTxt & "[" & cellTxt & "]"
    Next r

    Dim h As Object, res As String
    Set h = CreateObject("WinHttp.WinHttpRequest.5.1")
    On Error GoTo NG
    h.Open "POST", GAS_URL, False
    h.SetRequestHeader "Content-Type", "text/plain"
    h.Send "{""key"":" & J(GAS_KEY) & ",""roster"":[" & rowTxt & "]}"
    res = h.ResponseText
    On Error GoTo 0

    If InStr(res, """ok"":true") > 0 Then
        MsgBox "スプレッドシートに送りました。" & vbCrLf & "書き換え " & Num(res, "updated") & "人 / 追加 " & Num(res, "added") & "人", vbInformation
        ThisWorkbook.RefreshAll
    ElseIf InStr(res, """head""") > 0 Then
        MsgBox "「氏名」の列が見つかりませんでした。名簿のシートを開いてから実行してください。", vbExclamation
    ElseIf InStr(res, """key""") > 0 Then
        MsgBox "合言葉が違います。勧誘ノートからマクロをコピーし直してください。", vbExclamation
    Else
        MsgBox "うまく送れたか分かりませんでした。スプレッドシートの「名簿」を確かめてください。" & vbCrLf & Left(res, 200), vbExclamation
    End If
    Exit Sub
NG:
    MsgBox "送れませんでした。インターネットにつながっているか確かめてください。" & vbCrLf & Err.Description, vbExclamation
End Sub

' 文字を JSON の文字列にする(日本語は \uXXXX にして、文字化けしないようにする)
Private Function J(ByVal t As String) As String
    Dim i As Long, ch As Long, o As String
    o = """"
    For i = 1 To Len(t)
        ch = AscW(Mid$(t, i, 1)) And &HFFFF&
        If ch = 34 Then
            o = o & "\"""
        ElseIf ch = 92 Then
            o = o & "\\"
        ElseIf ch >= 32 And ch < 127 Then
            o = o & ChrW(ch)
        Else
            o = o & "\u" & Right$("000" & Hex$(ch), 4)
        End If
    Next i
    J = o & """"
End Function

Private Function Num(ByVal res As String, ByVal k As String) As String
    Dim p As Long, q As Long
    p = InStr(res, """" & k & """:")
    If p = 0 Then Num = "?": Exit Function
    p = p + Len(k) + 3
    q = p
    Do While q <= Len(res) And Mid$(res, q, 1) Like "[0-9]"
        q = q + 1
    Loop
    Num = Mid$(res, p, q - p)
End Function
