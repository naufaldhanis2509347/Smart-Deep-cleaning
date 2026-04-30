#include <iostream>
#include <filesystem>
#include <vector>
#include <map>
#include <algorithm>

using namespace std;
namespace fs = std::filesystem;

struct Item
{
    string name;
    string type;
    string status;
    string fullPath; // penting untuk hapus
};

// ================= HELPER =================
string toLower(string s)
{
    transform(s.begin(), s.end(), s.begin(), ::tolower);
    return s;
}

string trim(string s)
{
    s.erase(0, s.find_first_not_of(" "));
    s.erase(s.find_last_not_of(" ") + 1);
    return s;
}

// ================= LEVENSHTEIN =================
int levenshtein(string a, string b)
{
    int n = a.size(), m = b.size();
    vector<vector<int>> dp(n + 1, vector<int>(m + 1));

    for (int i = 0; i <= n; i++)
        dp[i][0] = i;
    for (int j = 0; j <= m; j++)
        dp[0][j] = j;

    for (int i = 1; i <= n; i++)
    {
        for (int j = 1; j <= m; j++)
        {
            if (a[i - 1] == b[j - 1])
                dp[i][j] = dp[i - 1][j - 1];
            else
                dp[i][j] = 1 + min({dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]});
        }
    }
    return dp[n][m];
}

// ================= STATUS FILE =================
string getStatus(string name, string ext)
{
    if (ext == ".tmp" || ext == ".cache")
        return "Sampah";
    if (name.find("_copy") != string::npos)
        return "Duplikat";
    if (ext == ".jpg" || ext == ".jpeg" || ext == ".png")
        return "Gambar";
    if (ext == ".mp4" || ext == ".mkv")
        return "Video";
    if (ext == ".mp3" || ext == ".wav")
        return "Audio";
    if (ext == ".pdf" || ext == ".docx" || ext == ".txt")
        return "Dokumen";
    return "Lainnya";
}

// ================= PATH RESOLVER =================
string resolvePath(string input)
{
    string base = getenv("USERPROFILE");
    input = toLower(trim(input));

    map<string, string> m = {
        {"desktop", "\\Desktop"},
        {"unduhan", "\\Downloads"},
        {"downloads", "\\Downloads"},
        {"dokumen", "\\Documents"},
        {"documents", "\\Documents"},
        {"gambar", "\\Pictures"},
        {"pictures", "\\Pictures"},
        {"musik", "\\Music"},
        {"music", "\\Music"},
        {"video", "\\Videos"},
        {"videos", "\\Videos"},
        {"screenshot", "\\Pictures\\Screenshots"},
        {"screenshots", "\\Pictures\\Screenshots"},
        {"rol kamera", "\\Pictures\\Camera Roll"},
        {"camera roll", "\\Pictures\\Camera Roll"},
        {"onedrive", "\\OneDrive"}};

    if (m.count(input))
        return base + m[input];

    if (input == "pc ini" || input == "this pc")
        return "ALL";

    string bestMatch = "";
    int bestScore = 999;

    for (auto &pair : m)
    {
        int dist = levenshtein(input, pair.first);
        if (dist < bestScore)
        {
            bestScore = dist;
            bestMatch = pair.first;
        }
    }

    if (bestScore <= 3)
    {
        cout << "Mungkin maksud anda: " << bestMatch << endl;
        return base + m[bestMatch];
    }

    return input;
}

// ================= SCAN =================
void scanRecursive(const fs::path &path, vector<Item> &items)
{
    error_code ec;

    for (fs::recursive_directory_iterator it(path, fs::directory_options::skip_permission_denied, ec), end;
         it != end;
         it.increment(ec))
    {
        if (ec)
        {
            ec.clear();
            continue;
        }

        Item item;
        item.name = it->path().filename().string();
        item.fullPath = it->path().string();

        if (it->is_directory(ec))
        {
            item.type = "Folder";
            item.status = "-";
        }
        else if (it->is_regular_file(ec))
        {
            item.type = "File";
            item.status = getStatus(item.name, it->path().extension().string());
        }
        else
            continue;

        items.push_back(item);
    }
}

void scanDrive(string drive, vector<Item> &items)
{
    error_code ec;

    cout << "Scan drive: " << drive << endl;

    for (auto &entry : fs::directory_iterator(drive, fs::directory_options::skip_permission_denied, ec))
    {
        if (ec)
        {
            ec.clear();
            continue;
        }

        try
        {
            if (entry.is_directory())
                scanRecursive(entry.path(), items);
            else if (entry.is_regular_file())
            {
                Item item;
                item.name = entry.path().filename().string();
                item.fullPath = entry.path().string();
                item.type = "File";
                item.status = getStatus(item.name, entry.path().extension().string());
                items.push_back(item);
            }
        }
        catch (...)
        {
        }
    }
}

// ================= DELETE =================
void deleteByStatus(vector<Item> &items, string target)
{
    cout << "\nYakin ingin menghapus semua [" << target << "]? (y/n): ";
    char confirm;
    cin >> confirm;

    if (confirm != 'y' && confirm != 'Y')
    {
        cout << "Dibatalkan.\n";
        return;
    }

    int deleted = 0;

    for (auto &i : items)
    {
        if (i.type == "File" && i.status == target)
        {
            try
            {
                if (fs::exists(i.fullPath))
                {
                    fs::remove(i.fullPath);
                    deleted++;
                }
            }
            catch (...)
            {
            }
        }
    }

    cout << "Berhasil menghapus " << deleted << " file.\n";
}

// ================= MAIN =================
int main()
{
    system("chcp 65001 > nul");

    cout << "=========================================\n";
    cout << "   SAPUJAGAT - Smart & Cleaning Core\n";
    cout << "            BY S&N Studio\n";
    cout << "=========================================\n";

    string input;
    cout << "Masukkan folder: ";
    getline(cin, input);

    string path = resolvePath(input);
    vector<Item> items;

    cout << "\nScanning...\n";

    if (path == "ALL")
    {
        for (char d = 'C'; d <= 'Z'; d++)
        {
            string drive = string(1, d) + ":\\";

            if (fs::exists(drive))
                scanDrive(drive, items);
        }
    }
    else
    {
        if (!fs::exists(path))
        {
            cout << "Folder tidak ditemukan\n";
            return 1;
        }

        scanRecursive(path, items);
    }

    int gambar = 0, video = 0, audio = 0, sampah = 0, dokumen = 0, duplikat = 0, lainnya = 0;
    long long totalSize = 0; // In a real app we'd get file sizes too

    for (auto &i : items)
    {
        if (i.status == "Gambar") gambar++;
        else if (i.status == "Video") video++;
        else if (i.status == "Audio") audio++;
        else if (i.status == "Sampah") sampah++;
        else if (i.status == "Dokumen") dokumen++;
        else if (i.status == "Duplikat") duplikat++;
        else lainnya++;
    }

    cout << "\n[ ANALISIS GARIS BESAR ]\n";
    string dominant = "Lainnya";
    int maxCount = lainnya;
    if (gambar > maxCount) { maxCount = gambar; dominant = "Gambar"; }
    if (video > maxCount) { maxCount = video; dominant = "Video"; }
    if (audio > maxCount) { maxCount = audio; dominant = "Audio"; }
    if (sampah > maxCount) { maxCount = sampah; dominant = "Sampah"; }
    if (dokumen > maxCount) { maxCount = dokumen; dominant = "Dokumen"; }
    if (duplikat > maxCount) { maxCount = duplikat; dominant = "Duplikat"; }

    cout << "Folder ini secara garis besar berisi " << dominant << ".\n";
    if (dominant == "Gambar" || dominant == "Video") cout << "Menunjukkan folder Desain atau Dokumentasi Visual.\n";
    else if (dominant == "Dokumen") cout << "Tampaknya merupakan pusat Arsip Data Pekerjaan.\n";
    else if (dominant == "Sampah") cout << "Mayoritas adalah Cache/Sistem, aman untuk dibersihkan.\n";

    cout << "\n[ HASIL IDENTIFIKASI ]\n";
    cout << "Total item : " << items.size() << endl;
    cout << "Sampah     : " << sampah << " item (Risiko: Sangat Rendah)\n";
    cout << "Duplikat   : " << duplikat << " item (Risiko: Rendah)\n";
    cout << "Gambar     : " << gambar << " item (Risiko: Sedang)\n";
    cout << "Video      : " << video << " item (Risiko: Sedang)\n";
    cout << "Audio      : " << audio << " item (Risiko: Rendah)\n";
    cout << "Dokumen    : " << dokumen << " item (Risiko: Tinggi)\n";

    // ================= MENU HAPUS =================
    cout << "\n[ MENU PEMBERSIHAN ]\n";
    cout << "1. Bersihkan Sampah\n";
    cout << "2. Bersihkan Duplikat\n";
    cout << "3. Bersihkan Gambar\n";
    cout << "4. Batal\n";
    cout << "Pilih: ";

    int pilih;
    cin >> pilih;

    switch (pilih)
    {
    case 1:
        deleteByStatus(items, "Sampah");
        break;
    case 2:
        deleteByStatus(items, "Duplikat");
        break;
    case 3:
        deleteByStatus(items, "Gambar");
        break;
    default:
        cout << "Tidak ada file dihapus.\n";
    }

    return 0;
}