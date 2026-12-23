using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;

namespace Difforder
{
    // Use the system file dialog in folder mode. A topmost owner keeps the
    // dialog in front of the browser even when the server has no console.
    internal static class FolderPicker
    {
        const uint PickFolders = 0x20, ForceFileSystem = 0x40, PathMustExist = 0x800;
        const uint FileSystemPath = 0x80058000;
        const int Cancelled = unchecked((int)0x800704C7);

        [ComImport, Guid("42F85136-DB7E-439C-85F1-E4075D135FC8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IFileDialog
        {
            [PreserveSig] int Show(IntPtr owner);
            void SetFileTypes();
            void SetFileTypeIndex();
            void GetFileTypeIndex();
            void Advise();
            void Unadvise();
            void SetOptions(uint flags);
            void GetOptions(out uint flags);
            void SetDefaultFolder();
            void SetFolder();
            void GetFolder();
            void GetCurrentSelection();
            void SetFileName();
            void GetFileName();
            void SetTitle([MarshalAs(UnmanagedType.LPWStr)] string title);
            void SetOkButtonLabel([MarshalAs(UnmanagedType.LPWStr)] string label);
            void SetFileNameLabel();
            void GetResult(out IShellItem result);
        }

        [ComImport, Guid("43826D1E-E718-42EE-BC55-A1E261C37BFE"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
        interface IShellItem
        {
            void BindToHandler();
            void GetParent();
            void GetDisplayName(uint format, [MarshalAs(UnmanagedType.LPWStr)] out string name);
        }

        public static void Choose()
        {
            using (var owner = new Form {
                Text = "difforder", TopMost = true, Opacity = 0,
                StartPosition = FormStartPosition.CenterScreen,
                ShowInTaskbar = true, Size = new Size(1, 1),
                Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath)
            })
            {
                var clsid = new Guid("DC1C5A9C-E88A-4DDE-A5A1-60F82A20AEF7");
                var dialog = (IFileDialog)Activator.CreateInstance(Type.GetTypeFromCLSID(clsid));
                uint options;
                dialog.GetOptions(out options);
                dialog.SetOptions(options | PickFolders | ForceFileSystem | PathMustExist);
                dialog.SetTitle("Choose a project folder for difforder");
                dialog.SetOkButtonLabel("Select folder");
                owner.Show();
                owner.Activate();
                var result = dialog.Show(owner.Handle);
                if (result == Cancelled) return;
                Marshal.ThrowExceptionForHR(result);
                IShellItem item;
                dialog.GetResult(out item);
                string folder;
                item.GetDisplayName(FileSystemPath, out folder);
                using (var writer = new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)))
                    writer.Write(folder);
            }
        }
    }
}
