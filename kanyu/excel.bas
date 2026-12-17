' 勧誘ノート: Excel の名簿と、Googleスプレッドシートの「名簿」シートを同じにするマクロ(Windows の Excel 用)
' - 開いているシートの「氏名」の列がある表を使う。見出し(氏名・ふりがな・合否・志望学部・出身チーム・ポジション・備考)で合わせる
' - Excel で直したところはスプレッドシートへ、スプレッドシートで変わったところ(新しい申込・合否など)は Excel へ入る
' - どちらにも、片方にだけいる人を足す(消さない)。見出しがスプレッドシートにない列(入部意思など)はそのまま
' 内容は Excel から Google に直接送られ、ほかには送られない
Const GAS_URL As String = "__URL__"
Const GAS_KEY As String = "__KEY__"

Sub スプレッドシートと同期()
    Dim ws As Worksheet, rg As Range, r As Long, c As Long, cellTxt As String, rowTxt As String, v As Variant
    Set ws = ActiveSheet
    Set rg = ws.UsedRange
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
    h.Send "{""key"":" & J(GAS_KEY) & ",""v"":2,""roster"":[" & rowTxt & "]}"
    res = Replace(h.ResponseText, vbCr, "")
    On Error GoTo 0

    If Left$(res, 3) <> "OK" & vbTab Then
        If InStr(res, "head") > 0 Then
            MsgBox "「氏名」の列が見つかりませんでした。名簿のシートを開いてから実行してください。", vbExclamation
        ElseIf InStr(res, "key") > 0 Then
            MsgBox "合言葉が違います。勧誘ノートからマクロをコピーし直してください。", vbExclamation
        Else
            MsgBox "うまくいったか分かりませんでした。スプレッドシートのコードを新しくしたか(新バージョンでデプロイ)確かめてください。" & vbCrLf & Left$(res, 200), vbExclamation
        End If
        Exit Sub
    End If

    ' スプレッドシートの内容を Excel に入れる(違うマスだけ書く)
    Dim lines() As String, f() As String, m() As String, i As Long, k As Long, rr As Long, newRow As Long
    Dim cell As Range, s As String, got As Long, changed As Long, d() As String
    lines = Split(res, vbLf)
    f = Split(lines(0), vbTab)
    m = Split(lines(1), vbTab)
    newRow = rg.Row + rg.Rows.Count
    Application.ScreenUpdating = False
    For i = 2 To UBound(lines)
        If Len(lines(i)) > 0 Then
            d = Split(lines(i), vbTab)
            If CLng(d(0)) >= 0 Then
                rr = rg.Row + CLng(d(0))
            Else
                rr = newRow
                newRow = newRow + 1
                got = got + 1
                ws.Rows(rr - 1).Copy
                ws.Rows(rr).PasteSpecial Paste:=xlPasteFormats
                Application.CutCopyMode = False
            End If
            For k = 0 To UBound(m)
                If CLng(m(k)) >= 0 And k + 1 <= UBound(d) Then
                    Set cell = ws.Cells(rr, rg.Column + CLng(m(k)))
                    s = U(d(k + 1))
                    v = cell.Value
                    If IsError(v) Then v = ""
                    If Trim$(CStr(v)) <> s Then
                        If Left$(s, 1) = "=" Or Left$(s, 1) = "+" Or Left$(s, 1) = "-" Or Left$(s, 1) = "@" Then s = "'" & s
                        cell.Value = s
                        If CLng(d(0)) >= 0 Then changed = changed + 1
                    End If
                End If
            Next k
        End If
    Next i
    Application.ScreenUpdating = True

    MsgBox "スプレッドシートと同じにしました。" & vbCrLf & _
        "スプレッドシート: 書き換え " & f(1) & "人 / 追加 " & f(2) & "人" & vbCrLf & _
        "Excel: 書き換え " & changed & "か所 / 追加 " & got & "人", vbInformation
    Exit Sub
NG:
    MsgBox "送れませんでした。インターネットにつながっているか確かめてください。" & vbCrLf & Err.Description, vbExclamation
End Sub

' 前の名前でも動くように
Sub スプレッドシートへ送る()
    スプレッドシートと同期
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

' \uXXXX を文字に戻す
Private Function U(ByVal t As String) As String
    Dim i As Long, o As String
    i = 1
    Do While i <= Len(t)
        If Mid$(t, i, 2) = "\u" Then
            o = o & ChrW(CLng("&H" & Mid$(t, i + 2, 4)) And &HFFFF&)
            i = i + 6
        Else
            o = o & Mid$(t, i, 1)
            i = i + 1
        End If
    Loop
    U = o
End Function
