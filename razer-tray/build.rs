// native-dialog uses TaskDialogIndirect, which only exists with Common Controls v6.
fn main() {
    embed_resource::compile("razer-tray.rc", embed_resource::NONE)
        .manifest_required()
        .unwrap();
}