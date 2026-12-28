' 勧誘ノート: Excel の名簿と、Googleスプレッドシートの「名簿」シートを同じにするマクロ(Windows の Excel 用)
' - 開いているシートの「氏名」の列がある表を使う。見出し(氏名・ふりがな・合否・志望学部・出身チーム・ポジション・備考)で合わせる
' - Excel で直したところはスプレッドシートへ、スプレッドシートで変わったところ(新しい申込・合否など)は Excel へ入る
' - Excel が一番。片方にだけいる人は足す。同じ人が何行もあるときは上の行にまとめる。勧誘ノートで消した人は消す
' - 足した人には続きの番号を入れ、上の行と同じ書式にする。見出しがスプレッドシートにない列はそのまま
' - 合格の行は、ほかの合格の行と同じ色・書式にする
' - 一度「スプレッドシートと同期」を押したブックとシートは、次から開くたびに自動で同期する(個人用マクロブックに入れたとき)
' 内容は Excel から Google に直接送られ、ほかには送られない
Const GAS_URL As String = "__URL__"
Const GAS_KEY As String = "__KEY__"

Private synced As Collection ' 開いてから自動で同期したブック
Private nextCheck As Date
Private barUntil As Date

' 手で押したとき: 開いているシートで同期する。このブックとシートを覚えて、次から開いたときに自動で同期する
Sub スプレッドシートと同期()
    If SyncSheet(ActiveSheet, False) Then
        SaveSetting "kanyu", "sync", "book", ActiveWorkbook.Name
        SaveSetting "kanyu", "sync", "sheet", ActiveSheet.Name
        ' 見張りがまだなら始める(今のブックはもう同期したので、閉じてまた開いたときに自動で同期する)
        On Error Resume Next
        If synced Is Nothing Then Set synced = New Collection
        synced.Add ActiveWorkbook.Name, ActiveWorkbook.Name
        If nextCheck = 0 Then WatchBook
    End If
End Sub

' Excel を起動したとき(個人用マクロブックが開いたとき)に見張りを始め、閉じるときにやめる
Sub Auto_Open()
    WatchBook
End Sub
Sub Auto_Close()
    On Error Resume Next
    Application.OnTime nextCheck, "'" & ThisWorkbook.Name & "'!WatchBook", , False
End Sub

' 前に同期したブックが開かれたら、開くたびに1回だけ自動で同期する(5秒ごとに確かめる)
Sub WatchBook()
    Dim book As String, sh As String, wb As Workbook, ws As Worksheet, n As Variant, keep As Collection
    On Error Resume Next
    If synced Is Nothing Then Set synced = New Collection
    ' 閉じたブックは忘れる(また開いたら、また同期する)
    Set keep = New Collection
    For Each n In synced
        Set wb = Nothing
        Set wb = Workbooks(CStr(n))
        If Not wb Is Nothing Then keep.Add CStr(n), CStr(n)
    Next n
    Set synced = keep
    If barUntil > 0 And Now > barUntil Then Application.StatusBar = False: barUntil = 0
    book = GetSetting("kanyu", "sync", "book", "")
    sh = GetSetting("kanyu", "sync", "sheet", "")
    If Len(book) > 0 And Len(sh) > 0 Then
        Set wb = Nothing
        Set wb = Workbooks(book)
        If Not wb Is Nothing Then
            n = Empty
            n = synced(book)
            If IsEmpty(n) Then
                synced.Add book, book
                Set ws = Nothing
                Set ws = wb.Worksheets(sh)
                If Not ws Is Nothing Then SyncSheet ws, True
                Application.ScreenUpdating = True
            End If
        End If
    End If
    nextCheck = Now + TimeValue("00:00:05")
    Application.OnTime nextCheck, "'" & ThisWorkbook.Name & "'!WatchBook"
End Sub

' 知らせる: 手で押したときは画面に、自動のときは下の帯(ステータスバー)に出す
Private Sub Say(ByVal msg As String, ByVal quiet As Boolean, Optional ByVal style As VbMsgBoxStyle = vbInformation)
    If quiet Then
        Application.StatusBar = "勧誘ノート: " & Replace(msg, vbCrLf, " ")
        barUntil = Now + TimeValue("00:00:15")
    Else
        MsgBox msg, style
    End If
End Sub

Private Function SyncSheet(ws As Worksheet, ByVal quiet As Boolean) As Boolean
    Dim rg As Range, r As Long, c As Long, cellTxt As String, rowTxt As String, v As Variant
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
    h.Send "{""key"":" & J(GAS_KEY) & ",""v"":3,""roster"":[" & rowTxt & "]}"
    res = Replace(h.ResponseText, vbCr, "")
    On Error GoTo 0

    If Left$(res, 3) <> "OK" & vbTab Then
        If InStr(res, "head") > 0 Then
            Say "「氏名」の列が見つかりませんでした。名簿のシートを開いてから実行してください。", quiet, vbExclamation
        ElseIf InStr(res, "key") > 0 Then
            Say "合言葉が違います。勧誘ノートからマクロをコピーし直してください。", quiet, vbExclamation
        Else
            Say "うまくいったか分かりませんでした。スプレッドシートのコードを新しくしたか(新バージョンでデプロイ)確かめてください。" & vbCrLf & Left$(res, 200), quiet, vbExclamation
        End If
        Exit Function
    End If

    ' スプレッドシートの内容を Excel に入れる(違うマスだけ書く)
    Dim lines() As String, f() As String, m() As String, i As Long, k As Long, rr As Long, newRow As Long
    Dim cell As Range, s As String, got As Long, changed As Long, d() As String
    Dim dels As New Collection, noCol As Boolean, maxNo As Double, nums As Long, filled As Long, lastRow As Long
    Dim nameCol As Long, firstCol As Long, lastCol As Long, hdr As Long, slot As Long, moved As Long
    lines = Split(res, vbLf)
    f = Split(lines(0), vbTab)
    m = Split(lines(1), vbTab)
    nameCol = rg.Column + CLng(m(0))
    lastCol = rg.Column + rg.Columns.Count - 1
    ' 見出し(氏名)の行
    hdr = rg.Row
    Do While hdr < rg.Row + rg.Rows.Count - 1 And Replace(Replace(Trim$(CStr(ws.Cells(hdr, nameCol).Value)), " ", ""), "　", "") <> "氏名"
        hdr = hdr + 1
    Loop
    lastRow = rg.Row + rg.Rows.Count - 1
    Do While lastRow > rg.Row And Application.WorksheetFunction.CountA(ws.Rows(lastRow)) = 0
        lastRow = lastRow - 1
    Loop
    newRow = lastRow + 1
    ' 1列目が番号の列(スプレッドシートと合わせない列)なら、足した人に続きの番号を入れる
    noCol = True
    For k = 0 To UBound(m)
        If CLng(m(k)) = 0 Then noCol = False
    Next k
    For r = hdr + 1 To lastRow
        v = ws.Cells(r, rg.Column).Value
        If Not IsError(v) Then
            If Len(Trim$(CStr(v))) > 0 And Len(Trim$(CStr(ws.Cells(r, nameCol).Value))) > 0 Then
                filled = filled + 1
                If IsNumeric(v) Then nums = nums + 1: If CDbl(v) > maxNo Then maxNo = CDbl(v)
            End If
        End If
    Next r
    If nums = 0 Or nums * 2 < filled Then noCol = False
    firstCol = rg.Column
    If noCol Then firstCol = rg.Column + 1
    Application.ScreenUpdating = False
    For i = 2 To UBound(lines)
        If Left$(lines(i), 2) = "D" & vbTab Then
            dels.Add CLng(Mid$(lines(i), 3))
        ElseIf Len(lines(i)) > 0 Then
            d = Split(lines(i), vbTab)
            If CLng(d(0)) >= 0 Then
                rr = rg.Row + CLng(d(0))
            Else
                rr = newRow
                newRow = newRow + 1
                got = got + 1
                ws.Rows(lastRow).Copy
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
    ' 同じ人の2行目と、勧誘ノートで消した人の行を消す(下から)
    For i = dels.Count To 1 Step -1
        ws.Rows(rg.Row + dels(i)).Delete
    Next i
    ' 表の途中に空いている行(氏名が空)があれば、下の人を上に詰める(書式は空いていた行のもの。番号はその人の番号)
    Dim vac As New Collection, endRow As Long
    endRow = ws.Cells(ws.Rows.Count, nameCol).End(xlUp).Row
    slot = 0
    For r = hdr + 1 To endRow
        If Len(Trim$(CStr(ws.Cells(r, nameCol).Value))) = 0 Then
            If slot = 0 Then slot = r
        ElseIf slot > 0 Then
            ws.Range(ws.Cells(slot, firstCol), ws.Cells(slot, lastCol)).Value = ws.Range(ws.Cells(r, firstCol), ws.Cells(r, lastCol)).Value
            ws.Range(ws.Cells(r, firstCol), ws.Cells(r, lastCol)).ClearContents
            If noCol Then
                If Len(Trim$(CStr(ws.Cells(r, rg.Column).Value))) > 0 Then ws.Cells(slot, rg.Column).Value = ws.Cells(r, rg.Column).Value
                ws.Cells(r, rg.Column).ClearContents
            End If
            vac.Add r
            moved = moved + 1
            Do
                slot = slot + 1
            Loop While Len(Trim$(CStr(ws.Cells(slot, nameCol).Value))) > 0
        End If
    Next r
    ' 番号がない人に続きの番号を入れる
    endRow = ws.Cells(ws.Rows.Count, nameCol).End(xlUp).Row
    If noCol Then
        For r = hdr + 1 To endRow
            If Len(Trim$(CStr(ws.Cells(r, nameCol).Value))) > 0 And Len(Trim$(CStr(ws.Cells(r, rg.Column).Value))) = 0 Then
                maxNo = maxNo + 1
                ws.Cells(r, rg.Column).Value = maxNo
            End If
        Next r
    End If
    ' 詰めて空いた行のうち、表より下のものは消す(下から)
    For i = vac.Count To 1 Step -1
        If vac(i) > endRow Then
            If Application.WorksheetFunction.CountA(ws.Rows(vac(i))) = 0 Then ws.Rows(vac(i)).Delete
        End If
    Next i
    ' 合格の行を、ほかの合格の行と同じ色・書式にする(合格でなくなった行はその色を外す)
    Dim resCol As Long, sample As Long, pink As Long, pass As Boolean, t As String, hdrLast As Long, colored As Long
    If CLng(m(2)) >= 0 Then
        resCol = rg.Column + CLng(m(2))
        hdrLast = ws.Cells(hdr, ws.Columns.Count).End(xlToLeft).Column
        endRow = ws.Cells(ws.Rows.Count, nameCol).End(xlUp).Row
        For r = hdr + 1 To endRow
            t = CStr(ws.Cells(r, resCol).Text)
            If InStr(t, "合格") > 0 And InStr(t, "不合格") = 0 And ws.Cells(r, nameCol).Interior.ColorIndex <> xlNone Then sample = r: Exit For
        Next r
        If sample > 0 Then pink = ws.Cells(sample, nameCol).Interior.Color Else pink = RGB(253, 228, 242)
        For r = hdr + 1 To endRow
            If Len(Trim$(CStr(ws.Cells(r, nameCol).Value))) > 0 Then
                t = CStr(ws.Cells(r, resCol).Text)
                pass = InStr(t, "合格") > 0 And InStr(t, "不合格") = 0
                If pass And ws.Cells(r, nameCol).Interior.Color <> pink Then
                    If sample > 0 Then
                        ws.Range(ws.Cells(sample, firstCol), ws.Cells(sample, hdrLast)).Copy
                        ws.Cells(r, firstCol).PasteSpecial Paste:=xlPasteFormats
                        Application.CutCopyMode = False
                    Else
                        ws.Range(ws.Cells(r, firstCol), ws.Cells(r, hdrLast)).Interior.Color = pink
                        ws.Cells(r, resCol).Font.Color = RGB(255, 0, 0)
                        ws.Cells(r, resCol).Font.Bold = True
                    End If
                    colored = colored + 1
                ElseIf Not pass And ws.Cells(r, nameCol).Interior.Color = pink And ws.Cells(r, nameCol).Interior.ColorIndex <> xlNone Then
                    For c = firstCol To hdrLast
                        If ws.Cells(r, c).Interior.Color = pink Then ws.Cells(r, c).Interior.ColorIndex = xlNone
                    Next c
                    ws.Cells(r, resCol).Font.ColorIndex = xlAutomatic
                    ws.Cells(r, resCol).Font.Bold = False
                End If
            End If
        Next r
    End If
    Application.ScreenUpdating = True

    SyncSheet = True
    Say "スプレッドシートと同じにしました。" & vbCrLf & _
        "スプレッドシート: 書き換え " & f(1) & "人 / 追加 " & f(2) & "人" & vbCrLf & _
        "Excel: 書き換え " & changed & "か所 / 追加 " & got & "人 / 削除 " & dels.Count & "人 / 上に詰めた " & moved & "人 / 合格の色 " & colored & "人", quiet
    Exit Function
NG:
    Application.ScreenUpdating = True
    Say "送れませんでした。インターネットにつながっているか確かめてください。" & vbCrLf & Err.Description, quiet, vbExclamation
End Function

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
