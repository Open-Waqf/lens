// Single-source i18n registry: locale config + messages live in this file.

export type TextDirection = 'ltr' | 'rtl';

const STORAGE_KEY = 'sahifah.locale';
const DEFAULT_LOCALE = 'en' as const;

const EN_MESSAGES = {
    // Scan Page
    'scan.title': 'Scan',
    'scan.add_pages': 'Add pages',
    'scan.retake': 'Retake',
    'scan.auto_capture': 'Auto Capture',
    'scan.import_unavailable': 'Import unavailable',
    'scan.import_some_failed': 'Photos that could not be opened: {{failed}} of {{total}}. The others were added.',
    'share_in.photos_only': 'Lens can only open photos (JPEG, PNG, WebP).',
    'share_in.unreadable': 'Lens could not read this photo. Save it on this phone and try again.',
    'share_in.still_working': 'Lens is still working. Share the photo again when it is done.',
    'share_in.too_many': 'A document has at most {{max}} pages. Photos left out: {{count}}. Share them again after this.',
    'share_in.finish_first': 'Save or close this page first, then share the photo again.',
    'scan.capture_failed': 'Capture failed',
    'scan.max_pages_reached': 'Maximum page limit reached ({{max}}). Please save this document before adding more.',
    'scan.permission_title': 'Camera Access Blocked',
    'scan.permission_body': 'Camera access is blocked. Try again after granting permission, or continue now by importing files.',
    'scan.try_again': 'Try Again',
    'scan.import_files': 'Import from Files',
    'scan.open_camera': 'Open Camera',
    'scan.start_scanner': 'Start Scanner',
    'scan.mode_quick_desc': 'Finds the page edges and cleans the picture.',
    'scan.import_docs': 'Import a photo',
    'scan.importing_files': 'Importing files...',
    'scan.done': 'Done',
    'scan.share_pdf': 'Share as PDF',
    'scan.scan_another': 'Scan another page',
    'scan.idle_hint_web': 'Point the camera at a page, or import a photo.',
    'scan.toggle_torch': 'Toggle Torch',
    'scan.edit_page': 'Edit page',
    'scan.remove_page': 'Remove page',
    'scan.retake_body': 'Capture will replace the selected page',
    'scan.picker_error': 'Could not open picker: {{error}}',
    'scan.quick_scan_failed': 'Quick scan failed: {{error}}',
    'scan.thumbnail_alt': 'Page thumbnail {{index}}',
    'scan.capture': 'Capture',
    'scan.edges_unclear': 'Document edges unclear — adjust the crop manually',

    // Overlay / Guidance
    'scan.guide_align': 'Align document here',
    'scan.guide_hold_steady': 'Hold steady',
    'scan.guide_move_closer': 'Move closer',
    
    // Editor / Review
    'scan.review_title': 'Reviewing imported pages',
    'scan.review_pages': '{{current}}/{{total}}',
    'scan.stop_review': 'Stop Reviewing?',
    'scan.stop_review_body': 'You have {{count}} unedited page(s) remaining. They will be saved as is.',
    'scan.discard_edits': 'Discard Edits?',
    'scan.discard_capture': 'Discard Capture?',
    'scan.discard_body': 'This action cannot be undone.',
    'scan.save_scan': 'Save Scan',
    'scan.share_as_title': 'Share as',
    'scan.share_as_jpg': 'Share as JPG',
    'scan.share_as_pdf': 'Share as PDF',
    'scan.back_to_document': 'Back to Document',
    'scan.back_to_library': 'Back to Library',

    // Common
    'common.cancel': 'Cancel',
    'common.delete': 'Delete',
    'common.discard': 'Discard',
    'common.stop': 'Stop Reviewing',
    'common.document': 'Document',
    'common.unsort': 'Remove folder',
    'common.share_now': 'Share',
    'common.back': 'Back',
    'common.confirm': 'Confirm',
    'common.loading': 'Loading...',
    'common.close': 'Close',
    'common.processing': 'Processing...',

    // Library
    'library.title': 'Library',
    'library.search_placeholder': 'Search docs & content...',
    'library.all_docs': 'All Documents',
    'library.unsorted': 'No folder',
    'library.no_scans': 'No scans yet',
    'library.no_scans_body': 'Tap + below to scan your first document. It stays on this phone: no cloud, no account.',
    'app.get_on_play': 'Get it on Google Play',
    'library.delete_folder_title': 'Remove folder?',
    'library.delete_folder_body': 'The documents in "{{folder}}" stay in your library, without a folder.',
    'library.folder_removed': 'Folder "{{folder}}" removed',
    'library.moved_out': 'Moved out of the folder',
    'library.moved_to': 'Moved to "{{folder}}"',
    'library.move_to_folder': 'Move to Folder',
    'library.delete_selected_count': 'Delete ({{count}})',
    'library.move_selected': 'Move Selected To Folder',
    'library.move_confirm': 'Move',
    'library.group_by_folder_title': 'Show by folder',
    'library.select_title': 'Select',
    'library.unsort_folder_title': 'Remove folder',
    'library.protect_data': 'Protect Your Data',
    'library.protect_body': 'You have {{count}} documents stored locally. If you lose your device or clear browser data, these will be lost forever.',
    'library.create_backup': 'Create an Encrypted Backup now →',
    'library.no_results': 'No documents match "{{query}}"',
    'library.clear_filters': 'Clear search',
    'library.analyzing': 'Reading',
    'library.analyzing_docs': 'Documents...',

    // Doc Page
    'doc.library_back': 'Library',
    'doc.title_label': 'Title',
    'doc.folder_label': 'Folder',
    'doc.folder_placeholder': 'e.g. Finance',
    'doc.find_label': 'Find in document',
    'doc.find_placeholder': 'Search text...',
    'doc.show_text': 'Text',
    'doc.copy_text': 'Copy text',
    'doc.copied_text': 'Text copied.',
    'doc.copy_failed': 'Could not copy text to clipboard.',
    'doc.edit_ocr_text': 'Correct the text',
    'doc.edit_ocr_help': 'Correct what was read wrongly. Copy and search use your text.',
    'doc.ocr_text_placeholder': 'Type the corrected text...',
    'doc.save_ocr_text': 'Save text',
    'doc.reset_ocr_text': 'Back to the text Lens read',
    'doc.ocr_text_saved': 'Your text is saved.',
    'doc.ocr_text_reset': 'Back to the text Lens read.',
    'doc.no_text': 'No text detected in this document yet.',
    'doc.export_pdf': 'Share as PDF',
    'doc.more': 'More',
    'doc.page_edit': 'Edit',
    'doc.page_share': 'Share',
    'doc.delete_doc_action': 'Delete document',
    'doc.export_pdf_small': 'Smaller PDF',
    'doc.share_images': 'Share Images',
    'doc.add_pages': 'Add Pages',
    'doc.generating_pdf': 'Generating PDF',
    'doc.delete_page_title': 'Delete Page?',
    'doc.page_label': 'Page {{count}}',
    'doc.share_failed_zip': 'Sharing failed. Try sharing the pages one by one, or export a PDF.',
    'doc.browser_share_zip': 'This browser cannot share several files at once. Export a PDF instead.',
    'doc.not_found': 'Document not found',
    'doc.filtered_by_search': 'Filtered by search',
    'doc.share_image_title': 'Share this image',
    'doc.page_not_found': 'Page not found',
    'doc.edit_load_failed': 'Could not load image for editing',
    'doc.viewer_load_failed': 'Failed to load image',
    'doc.pages_count': 'Pages ({{count}})',
    'doc.open_page': 'Open page {{count}}',
    'doc.drag_reorder': 'Drag to reorder pages',
    'doc.clear_search': 'Clear search',
    'doc.viewer_close': 'Close viewer',
    'doc.viewer_prev': 'Previous page',
    'doc.viewer_next': 'Next page',

    // Page Editor
    'editor.clear_error': 'Close',
    'editor.crop': 'Crop',
    'editor.crop_done': 'Done cropping',
    'editor.filter': 'Filter',
    'editor.auto_detect_edges': 'Auto detect edges',
    'editor.auto_short': 'AUTO',
    'editor.rotate_90': 'Rotate 90°',
    'editor.undo': 'Undo',
    'editor.invalid_selection': 'Invalid selection',
    'editor.filter_original': 'Original',
    'editor.filter_clean': 'Clean',
    'editor.filter_bw': 'Black & white',
    'editor.load_failed': 'Failed to load image',

    // Settings / Backup
    'settings.encrypt_backup_title': 'Encrypt Backup',
    'settings.encrypt_backup_desc': 'Choose a password. If you lose it, this backup cannot be opened.',
    'settings.title': 'Settings',
    'settings.local_storage': 'Local Storage',
    'settings.data_management': 'Data Management',
    'settings.export_confirm': 'Export',
    'settings.backup_password_placeholder': 'Password',
    'settings.decrypt_backup_title': 'Restore backup',
    'settings.decrypt_backup_desc': 'Enter the password of this backup.',
    'settings.restore_confirm': 'Restore',
    'settings.restore_password_placeholder': 'Password',
    'settings.backup_password_required': 'Password is required for .slbk export.',
    'settings.restore_password_required': 'Password is required for .slbk backups.',
    'settings.app_lock': 'App Lock',
    'settings.app_lock_desc': 'Ask for your fingerprint, face or phone PIN to open Lens',
    'settings.clipboard_auto_clear': 'Clipboard Auto-Clear',
    'settings.clipboard_auto_clear_desc': 'When enabled, text copied from the app is cleared after 60 seconds.',
    'settings.restore_incorrect_password': 'Incorrect password.',
    'settings.restore_corrupted_file': 'This backup file is damaged or incomplete. Your library was not changed.',
    'settings.restore_unsupported_version': 'This backup version is not supported. Update Lens and try again.',
    'settings.ocr_language': 'Text language',
    'settings.ocr_lang_ara_eng': 'Arabic + English (Default)',
    'settings.ocr_lang_ara': 'Arabic',
    'settings.ocr_lang_eng': 'English',
    'settings.storage_audit_title': 'Clean up leftover files',
    'settings.storage_audit_desc': 'Find and clean files not linked to any document.',
    'settings.storage_audit_running': 'Running...',
    'settings.storage_audit_idle': 'Run',
    'settings.storage_audit_found_short': 'Found {{count}}',
    'settings.storage_audit_deleted_short': 'Deleted {{count}}',
    'settings.storage_audit_found_body': 'Found {{count}} leftover files that belong to no document. Delete them?',
    'settings.storage_audit_delete': 'Delete',
    'settings.storage_audit_deleted': 'Deleted {{count}} leftover files.',
    'settings.storage_audit_no_orphans': 'No leftover files found.',
    'settings.storage_audit_failed': 'The clean-up failed: {{error}}',
    'settings.rebuild_index_title': 'Recover documents?',
    'settings.rebuild_index_desc': 'Lens makes documents again from the pages it finds. Documents already in your library stay as they are.',
    'settings.rebuild_index_confirm': 'Recover',
    'settings.rebuild_index_running': 'Recovering documents...',
    'settings.rebuild_index_done': 'Recovery complete. Restored {{docs}} documents and {{pages}} pages.',
    'settings.rebuild_index_failed': 'Recovery failed: {{error}}',
    'settings.auth_setup_unavailable': 'App Lock is off. Set a screen lock on your phone first, then try again.',
    'settings.restore_mode_title': 'Restore Backup',
    'settings.restore_mode_desc': 'This backup has {{count}} document(s). Add them to your library, or replace your library with them?',
    'settings.restore_mode_merge': 'Add to my library',
    'settings.restore_mode_replace': 'Replace my library',
    'settings.nuke_final_title': 'Erase everything?',
    'settings.nuke_final_desc': 'This erases all documents and settings in Lens. It cannot be undone.',
    'settings.nuke_final_confirm': 'Erase everything',
    'settings.nuke_running': 'Erasing...',
    'settings.nuke_failed': 'Could not erase everything: {{error}}',
    'settings.backup_creating': 'Creating Backup',
    'settings.backup_processing_item': 'Processing item {{current}} of {{total}}',
    'settings.privacy_body': 'This app is Offline Only. Your documents are stored locally and are never sent to any cloud server.',
    'settings.storage_native_info': 'Your documents are stored in this app\'s private storage on this phone.',
    'settings.storage_web_info': 'Kept by your browser, which may delete it when space is low.',
    'settings.persistence_request': 'Ask the browser to keep my documents',
    'settings.persistence_requesting': 'Requesting...',
    'settings.persistence_granted': 'Persistent storage granted.',
    'settings.persistence_already': 'Persistent storage already active.',
    'settings.persistence_denied_hint': 'Your browser did not allow this. Save a backup regularly.',
    'settings.persistence_failed': 'Persistent storage request failed: {{error}}',
    'settings.export_backup': 'Export Backup',
    'settings.export_backup_desc': 'An encrypted file you can keep anywhere',
    'settings.restore_backup': 'Restore Backup',
    'settings.restore_backup_desc': 'Merge or replace library',
    'settings.restore_picker_error': 'Could not open file picker: {{error}}',
    'settings.restore_file_unreadable': 'Lens could not read this file. Copy it to this phone\'s Downloads folder and try again. Your library was not changed.',
    'settings.restore_invalid_backup': 'This is not a Lens backup, or it is damaged. Your library was not changed.',
    'settings.restore_incomplete': 'This backup is incomplete: {{missing}} of {{total}} pages are missing from the file (it may have been cut off). Nothing was changed.',
    'settings.repair_library': 'Recover documents',
    'settings.repair_library_desc': 'Your list of documents is missing, but the pages are still on this device. Tap to bring them back.',
    'settings.erase_all_body': 'Erases all documents and settings in Lens for good.',
    'settings.never_backed_up': 'Never backed up. Export a backup to prevent data loss.',
    'settings.last_backup_line': 'Last backup: {{date}} ({{days}} days ago)',
    'settings.backup_recommended_suffix': ' - Backup Recommended',
    'settings.erasing': 'Erasing...',
    'settings.erase_everything': 'Erase everything',
    'settings.packaging_backup': 'Packaging backup...',
    'settings.backup_encrypting': 'Encrypting...',
    'settings.backup_encrypting_desc': 'Encrypting and saving — almost done.',
    'settings.backup_exported': 'Backup exported successfully.',
    'settings.decrypting_stream': 'Opening backup...',
    'settings.unpacking_library': 'Unpacking library...',
    'settings.restore_complete_processed': 'Restore complete. Processed {{count}} files.',
    'settings.restore_complete': 'Restore complete! You can return to the Library.',
    'settings.restore_failed': 'Restore failed: {{error}}',
    'settings.language': 'App Language',
    'settings.language_en': 'English',
    'settings.language_ar': 'Arabic',

    // Storage / backup reminders
    'storage.banner.title': 'Your browser may delete these documents',
    'storage.banner.body': 'This can happen when the device runs out of space. Save a backup to be safe.',
    'storage.banner.settings': 'Settings',
    'storage.banner.dismiss': 'Dismiss',
    'storage.risk.title': 'Your list of documents is missing',
    'storage.risk.body': 'The pages are still on this device. Open Settings to bring them back.',
    'storage.risk.recover': 'Recover',
    'storage.audit.auto_cleaned': 'Cleaned up {{count}} leftover file(s).',
    'nav.new_scan': 'New Scan',
    'nav.library': 'Library',
    'nav.settings': 'Settings',
    'app.fatal_title': 'Something went wrong',
    'app.reload': 'Reload App',
    'app.update_title': 'Update available',
    'app.update_body': 'A newer version is ready. Update when you are not in the middle of scanning.',
    'app.update_now': 'Update now',
    'app.update_later': 'Later',
    'app.factory_reset': 'Erase everything',
    'auth.locked_title': 'Lens is locked',
    'auth.prompt_title': 'Unlock Lens',
    'auth.locked_body': 'Use your fingerprint, face or phone PIN to open it.',
    'auth.locked_alt': 'Locked',
    'auth.unlock': 'Unlock',
    'auth.failed': 'Authentication failed. Try again.',
    'cropper.captured_alt': 'Captured image',
    'cropper.drag_hint': 'Drag to select crop area (optional)',
    'errors.render': 'Render error',
    'errors.generic': 'Error',
    'errors.camera_permission': 'Camera access is blocked. Allow camera permission and try again.',
    'errors.camera_unavailable': 'No camera is available on this device.',
    'errors.camera_busy': 'Camera is currently in use by another app. Close it and try again.',
    'errors.camera_constraints': 'This camera does not work with Lens.',
    'errors.native_file_access': 'Could not open this file. Choose it again, or move it to another folder first.',
    'errors.pdf_font_load_failed': 'Could not load the Arabic font ({{status}}).',
    'errors.pdf_font_invalid': 'The Arabic font is damaged. Reinstall Lens and try again.',
    'errors.pdf_arabic_font_required': 'Arabic text in a PDF needs the Arabic font. Reinstall Lens and try again.',
    'errors.pdf_arabic_line_font_required': 'Arabic text in a PDF needs the Arabic font. Reinstall Lens and try again.',
    'errors.pdf_generate_page_failed': 'Failed to generate PDF at page {{page}}.',
    'errors.editor_bitmap_missing': 'Could not show the page.',
    'errors.editor_encode_master_failed': 'Could not save the page.',
    'errors.editor_master_missing': 'Could not save the page.',
    'errors.editor_worker_crashed': 'The photo could not be processed (it may be too large for this phone). Try again.',
    'errors.background': 'Something went wrong. Please try again.',
    'errors.editor_thumb_missing': 'Could not save the page.',
    'errors.editor_encode_share_failed': 'Could not prepare the page for sharing.',
    'errors.editor_share_missing': 'Could not prepare the page for sharing.',
    'seo.app_name': 'Sahifah Lens',
    'seo.page_title': 'Sahifah Lens: free document scanner, offline, no ads',
    'seo.default_description': 'Free document scanner with no ads and no account. Scan to PDF and read the text (OCR) offline. Your documents stay on your device.',
    'seo.keywords': 'private scanner, offline OCR, local-first, encrypted backup, no cloud',
    'seo.locale': 'en_US',
    'seo.locale_alt': 'ar_AR',
    'settings.factory_reset_title': 'Erase everything?',
    'settings.factory_reset_body': 'This erases all documents and settings in Lens. It cannot be undone.',
    'settings.factory_reset_confirm': 'Erase everything',
    'errors.opfs_security': 'Local secure storage is blocked in this browser mode. Exit private mode and try again.',
    'library.page_count_one': '1 page',
    'library.page_count_other': '{{count}} pages',
    'undo.undo': 'Undo',
    'undo.doc_deleted': 'Document deleted',
    'undo.docs_deleted': 'Documents deleted: {{count}}',
    'undo.page_deleted': 'Page deleted',
    'undo.pages_deleted': 'Pages deleted: {{count}}',
    'doc.sign_with_signer': 'Sign with Signer',
    'doc.ocr_reading': 'Reading the text…',
    'doc.ocr_failed': 'The text of some pages could not be read.',
    'doc.folder_new': 'New folder…',
} as const;

const AR_MESSAGES = {
    ...EN_MESSAGES,
    // App / Navigation
    'nav.new_scan': 'مسح ضوئي جديد',
    'nav.library': 'المكتبة',
    'nav.settings': 'الإعدادات',
    'app.fatal_title': 'حدث خطأ ما',
    'app.reload': 'إعادة تحميل التطبيق',
    'app.update_title': 'يوجد تحديث متاح',
    'app.update_body': 'يتوفر إصدار أحدث. يمكن التحديث عند الانتهاء من المسح الضوئي.',
    'app.update_now': 'حدّث الآن',
    'app.update_later': 'لاحقًا',

    // Common
    'common.cancel': 'إلغاء',
    'common.delete': 'حذف',
    'common.discard': 'تجاهل',
    'common.document': 'مستند',
    'common.back': 'رجوع',
    'common.confirm': 'تأكيد',
    'common.loading': 'جارٍ التحميل...',
    'common.close': 'إغلاق',
    'common.processing': 'جارٍ المعالجة...',

    // Scan
    'scan.title': 'المسح الضوئي',
    'scan.add_pages': 'إضافة صفحات',
    'scan.auto_capture': 'التقاط تلقائي',
    'scan.import_unavailable': 'الاستيراد غير متاح',
    'scan.import_some_failed': 'صور تعذّر فتحها: {{failed}} من {{total}}. أُضيفت الصور الأخرى.',
    'share_in.photos_only': 'يفتح Lens الصور فقط (JPEG وPNG وWebP).',
    'share_in.unreadable': 'تعذّر على Lens قراءة هذه الصورة. احفظها في هاتفك ثم أعد المحاولة.',
    'share_in.still_working': 'ما زال Lens يعمل. شارك الصورة من جديد عند الانتهاء.',
    'share_in.too_many': 'الحد الأقصى لصفحات المستند: {{max}}. الصور التي لم تُضف: {{count}}. شاركها من جديد بعد هذا.',
    'share_in.finish_first': 'احفظ هذه الصفحة أو أغلقها أولًا، ثم شارك الصورة من جديد.',
    'scan.capture_failed': 'فشل الالتقاط',
    'scan.max_pages_reached': 'تم الوصول للحد الأقصى للصفحات ({{max}}). يرجى حفظ المستند قبل إضافة المزيد.',
    'scan.permission_title': 'تم حظر الوصول للكاميرا',
    'scan.permission_body': 'الوصول للكاميرا محظور. أعد المحاولة بعد منح الإذن أو تابع بالاستيراد من الملفات.',
    'scan.try_again': 'إعادة المحاولة',
    'scan.open_camera': 'فتح الكاميرا',
    'scan.start_scanner': 'بدء الماسح',
    'scan.mode_quick_desc': 'يحدد حواف الصفحة وينقّي الصورة.',
    'scan.import_files': 'استيراد من الملفات',
    'scan.import_docs': 'استيراد صورة',
    'scan.importing_files': 'جارٍ استيراد الملفات...',
    'scan.done': 'تم',
    'scan.share_pdf': 'مشاركة كملف PDF',
    'scan.scan_another': 'مسح صفحة أخرى ضوئيًا',
    'scan.idle_hint_web': 'وجّه الكاميرا نحو صفحة، أو استورد صورة.',
    'scan.toggle_torch': 'المصباح',
    'scan.edit_page': 'تعديل الصفحة',
    'scan.remove_page': 'إزالة الصفحة',
    'scan.retake_body': 'سيتم استبدال الصفحة المحددة باللقطة الجديدة',
    'scan.retake': 'إعادة الالتقاط',
    'scan.guide_align': 'حاذِ المستند داخل الإطار',
    'scan.guide_hold_steady': 'ثبّت الجهاز',
    'scan.guide_move_closer': 'اقترب أكثر',
    'scan.review_title': 'مراجعة الصفحات المستوردة',
    'scan.review_pages': '{{current}}/{{total}}',
    'scan.stop_review': 'إيقاف المراجعة؟',
    'scan.stop_review_body': 'الصفحات غير المعدّلة المتبقية: {{count}}. ستُحفظ كما هي.',
    'scan.discard_edits': 'تجاهل التعديلات؟',
    'scan.share_as_title': 'المشاركة بصيغة',
    'scan.share_as_jpg': 'مشاركة كصورة JPG',
    'scan.share_as_pdf': 'مشاركة كملف PDF',
    'scan.back_to_document': 'العودة إلى المستند',
    'scan.back_to_library': 'العودة إلى المكتبة',
    'scan.save_scan': 'حفظ الصفحة',
    'scan.discard_capture': 'تجاهل الالتقاط؟',
    'scan.discard_body': 'لا يمكن التراجع عن هذا الإجراء.',
    'scan.quick_scan_failed': 'فشل المسح الضوئي: {{error}}',
    'scan.thumbnail_alt': 'صورة مصغرة للصفحة {{index}}',
    'scan.capture': 'التقاط',
    'scan.edges_unclear': 'حواف المستند غير واضحة — اضبط الاقتصاص يدويًا',

    // Library
    'library.title': 'المكتبة',
    'library.search_placeholder': 'ابحث في المستندات والمحتوى...',
    'library.all_docs': 'كل المستندات',
    'library.unsorted': 'بلا مجلد',
    'library.no_scans': 'لا توجد مستندات بعد',
    'library.no_scans_body': 'اضغط + أدناه لمسح أول مستند ضوئيًا. يبقى على هذا الهاتف: بلا سحابة وبلا حساب.',
    'app.get_on_play': 'احصل عليه من Google Play',
    'library.no_results': 'لا توجد مستندات تطابق "{{query}}"',
    'library.clear_filters': 'إلغاء البحث',
    'library.analyzing': 'تجري القراءة',
    'library.analyzing_docs': 'المستندات...',

    // Document
    'doc.library_back': 'المكتبة',
    'doc.title_label': 'العنوان',
    'doc.folder_label': 'المجلد',
    'doc.folder_placeholder': 'مثال: الشؤون المالية',
    'doc.find_label': 'بحث داخل المستند',
    'doc.find_placeholder': 'ابحث في النص...',
    'doc.show_text': 'النص',
    'doc.copy_text': 'نسخ النص',
    'doc.copied_text': 'نُسخ النص.',
    'doc.copy_failed': 'تعذر نسخ النص إلى الحافظة.',
    'doc.edit_ocr_text': 'تصحيح النص',
    'doc.edit_ocr_help': 'صحّح ما قُرئ خطأً. يُستخدم نصّك للنسخ والبحث.',
    'doc.ocr_text_placeholder': 'اكتب النص المصحح...',
    'doc.save_ocr_text': 'حفظ النص',
    'doc.reset_ocr_text': 'العودة إلى النص الذي قرأه Lens',
    'doc.ocr_text_saved': 'حُفظ نصّك.',
    'doc.ocr_text_reset': 'عاد النص الذي قرأه Lens.',
    'doc.no_text': 'لا يوجد نص مستخرج في هذا المستند حتى الآن.',
    'doc.export_pdf': 'مشاركة كملف PDF',
    'doc.more': 'المزيد',
    'doc.page_edit': 'تعديل',
    'doc.page_share': 'مشاركة',
    'doc.delete_doc_action': 'حذف المستند',
    'doc.export_pdf_small': 'PDF أصغر حجمًا',
    'doc.share_images': 'مشاركة الصور',
    'doc.add_pages': 'إضافة صفحات',
    'doc.generating_pdf': 'جارٍ إنشاء ملف PDF',
    'doc.delete_page_title': 'حذف الصفحة؟',
    'doc.page_label': 'الصفحة {{count}}',
    'doc.not_found': 'لم يتم العثور على المستند',
    'doc.filtered_by_search': 'مُصفّى حسب البحث',
    'doc.share_image_title': 'مشاركة هذه الصورة',
    'doc.page_not_found': 'لم يتم العثور على الصفحة',
    'doc.edit_load_failed': 'تعذر تحميل الصورة للتعديل',
    'doc.viewer_load_failed': 'فشل تحميل الصورة',
    'doc.pages_count': 'الصفحات ({{count}})',
    'doc.open_page': 'فتح الصفحة {{count}}',
    'doc.drag_reorder': 'اسحب لإعادة ترتيب الصفحات',
    'doc.clear_search': 'إلغاء البحث',
    'doc.viewer_close': 'إغلاق العارض',
    'doc.viewer_prev': 'الصفحة السابقة',
    'doc.viewer_next': 'الصفحة التالية',

    // Page Editor
    'editor.clear_error': 'إغلاق',
    'editor.crop': 'اقتصاص',
    'editor.crop_done': 'إنهاء الاقتصاص',
    'editor.filter': 'فلتر',
    'editor.auto_detect_edges': 'اكتشاف الحواف تلقائيًا',
    'editor.auto_short': 'تلقائي',
    'editor.rotate_90': 'تدوير 90°',
    'editor.undo': 'تراجع',
    'editor.invalid_selection': 'تحديد غير صالح',
    'editor.load_failed': 'تعذر تحميل الصورة',
    'editor.filter_original': 'الأصل',
    'editor.filter_clean': 'منقّح',
    'editor.filter_bw': 'أبيض وأسود',

    // Settings
    'settings.title': 'الإعدادات',
    'settings.privacy_body': 'بياناتك تبقى على جهازك. لا حسابات ولا سحابة ولا تتبع.',
    'settings.data_management': 'إدارة البيانات',
    'settings.local_storage': 'التخزين المحلي',
    'settings.app_lock': 'قفل التطبيق',
    'settings.app_lock_desc': 'اطلب البصمة أو الوجه أو رمز الهاتف لفتح Lens',
    'settings.export_backup': 'تصدير نسخة احتياطية',
    'settings.export_backup_desc': 'ملف مشفّر يمكنك حفظه في أي مكان',
    'settings.export_confirm': 'تصدير',
    'settings.encrypt_backup_title': 'تشفير النسخة الاحتياطية',
    'settings.encrypt_backup_desc': 'اختر كلمة مرور. إذا فقدتها، فلن يمكن فتح هذه النسخة.',
    'settings.backup_password_placeholder': 'كلمة المرور',
    'settings.backup_password_required': 'كلمة المرور مطلوبة لتصدير .slbk.',
    'settings.packaging_backup': 'تجهيز النسخة الاحتياطية...',
    'settings.backup_encrypting': 'جارٍ التشفير...',
    'settings.backup_encrypting_desc': 'جارٍ التشفير والحفظ — يكاد ينتهي.',
    'settings.backup_creating': 'جارٍ إنشاء النسخة الاحتياطية',
    'settings.backup_processing_item': 'عنصر {{current}} من {{total}}',
    'settings.backup_exported': 'تم تصدير النسخة الاحتياطية بنجاح.',
    'settings.restore_backup': 'استعادة نسخة احتياطية',
    'settings.restore_backup_desc': 'دمج أو استبدال المكتبة',
    'settings.decrypt_backup_title': 'استعادة نسخة احتياطية',
    'settings.decrypt_backup_desc': 'أدخل كلمة مرور هذه النسخة.',
    'settings.restore_password_placeholder': 'كلمة المرور',
    'settings.restore_password_required': 'كلمة المرور مطلوبة لنُسَخ .slbk الاحتياطية.',
    'settings.restore_confirm': 'استعادة',
    'settings.restore_picker_error': 'تعذر فتح منتقي الملفات: {{error}}',
    'settings.restore_file_unreadable': 'تعذّر على Lens قراءة هذا الملف. انسخه إلى مجلد التنزيلات في هاتفك ثم أعد المحاولة. لم تتغير مكتبتك.',
    'settings.restore_invalid_backup': 'هذا الملف ليس نسخة احتياطية من Lens، أو أنه تالف. لم تتغير مكتبتك.',
    'settings.restore_incomplete': 'هذه النسخة الاحتياطية غير مكتملة: عدد الصفحات المفقودة {{missing}} من {{total}} (ربما انقطع حفظ الملف). لم يتغيّر شيء.',
    'settings.restore_mode_title': 'استعادة النسخة الاحتياطية',
    'settings.restore_mode_desc': 'عدد المستندات في هذه النسخة: {{count}}. هل تُضاف إلى مكتبتك أم تحلّ محلّها؟',
    'settings.restore_mode_merge': 'أضفها إلى مكتبتي',
    'settings.restore_mode_replace': 'استبدل مكتبتي',
    'settings.decrypting_stream': 'جارٍ فتح النسخة الاحتياطية...',
    'settings.unpacking_library': 'جارٍ فك المكتبة...',
    'settings.restore_complete_processed': 'اكتملت الاستعادة. عدد الملفات: {{count}}.',
    'settings.restore_complete': 'اكتملت الاستعادة! يمكنك الرجوع إلى المكتبة.',
    'settings.restore_failed': 'فشلت الاستعادة: {{error}}',
    'settings.storage_web_info': 'محفوظة في المتصفح، وقد يحذفها عند امتلاء الجهاز. صدّر نسخة احتياطية بانتظام.',
    'settings.storage_native_info': 'مستنداتك محفوظة في التخزين الخاص بهذا التطبيق على هذا الهاتف.',
    'settings.never_backed_up': 'لم يتم أخذ نسخة احتياطية من قبل. صدّر نسخة لتجنب فقدان البيانات.',
    'settings.last_backup_line': 'آخر نسخة احتياطية: {{date}} (الأيام منذ ذلك: {{days}})',
    'settings.backup_recommended_suffix': ' - يُنصح بالنسخ الاحتياطي',
    'settings.persistence_request': 'اطلب من المتصفح الاحتفاظ بمستنداتي',
    'settings.persistence_requesting': 'جارٍ الطلب...',
    'settings.persistence_granted': 'تم تفعيل التخزين الدائم.',
    'settings.persistence_already': 'التخزين الدائم مفعّل مسبقًا.',
    'settings.persistence_denied_hint': 'لم يسمح المتصفح بذلك. احفظ نسخة احتياطية بانتظام.',
    'settings.persistence_failed': 'فشل طلب التخزين الدائم: {{error}}',
    'settings.ocr_language': 'لغة قراءة النص',
    'settings.ocr_lang_ara_eng': 'العربية + الإنجليزية (افتراضي)',
    'settings.ocr_lang_ara': 'العربية',
    'settings.ocr_lang_eng': 'الإنجليزية',
    'settings.clipboard_auto_clear': 'محو الحافظة تلقائيًا',
    'settings.clipboard_auto_clear_desc': 'عند التفعيل، يُمحى النص المنسوخ من التطبيق بعد 60 ثانية.',
    'settings.storage_audit_title': 'تنظيف الملفات المتبقية',
    'settings.storage_audit_desc': 'اعثر على الملفات غير المرتبطة بأي مستند ونظّفها.',
    'settings.storage_audit_running': 'جارٍ التشغيل...',
    'settings.storage_audit_idle': 'تشغيل',
    'settings.storage_audit_found_short': 'تم العثور على {{count}}',
    'settings.storage_audit_deleted_short': 'تم حذف {{count}}',
    'settings.storage_audit_found_body': 'عُثر على ملفات متبقية لا تنتمي إلى أي مستند ({{count}}). هل تريد حذفها؟',
    'settings.storage_audit_delete': 'حذف',
    'settings.storage_audit_deleted': 'حُذفت الملفات المتبقية ({{count}}).',
    'settings.storage_audit_no_orphans': 'لا توجد ملفات متبقية.',
    'settings.storage_audit_failed': 'فشل التنظيف: {{error}}',
    'settings.repair_library': 'استعادة المستندات',
    'settings.repair_library_desc': 'قائمة مستنداتك مفقودة، لكن الصفحات ما زالت على هذا الجهاز. اضغط لاستعادتها.',
    'settings.rebuild_index_title': 'استعادة المستندات؟',
    'settings.rebuild_index_desc': 'يعيد Lens إنشاء المستندات من الصفحات التي يجدها. وتبقى المستندات الموجودة في مكتبتك كما هي.',
    'settings.rebuild_index_confirm': 'استعادة',
    'settings.rebuild_index_running': 'جارٍ استعادة المستندات...',
    'settings.rebuild_index_done': 'اكتملت الاستعادة. المستندات: {{docs}}، الصفحات: {{pages}}.',
    'settings.rebuild_index_failed': 'فشلت الاستعادة: {{error}}',
    'settings.auth_setup_unavailable': 'قفل التطبيق غير مفعّل. فعّل قفل الشاشة في هاتفك أولًا، ثم أعد المحاولة.',
    'settings.erase_all_body': 'يمحو كل ما في Lens من مستندات وإعدادات نهائيًا.',
    'settings.nuke_final_title': 'محو كل شيء؟',
    'settings.nuke_final_desc': 'سيُمحى كل ما في Lens من مستندات وإعدادات. لا يمكن التراجع.',
    'settings.nuke_final_confirm': 'محو كل شيء',
    'settings.nuke_running': 'جارٍ المحو...',
    'settings.nuke_failed': 'تعذّر محو كل شيء: {{error}}',
    'settings.erase_everything': 'محو كل شيء',
    'settings.language': 'لغة التطبيق',
    'settings.language_en': 'الإنجليزية',
    'settings.language_ar': 'العربية',
    'library.delete_selected_count': 'حذف ({{count}})',
    'library.move_selected': 'نقل المحدد إلى مجلد',
    'auth.locked_title': 'Lens مقفل',
    'auth.prompt_title': 'فتح Lens',
    'auth.locked_body': 'استخدم البصمة أو الوجه أو رمز الهاتف لفتحه.',
    'auth.locked_alt': 'مقفل',
    'auth.unlock': 'فتح',
    'auth.failed': 'فشلت المصادقة. حاول مرة أخرى.',
    'cropper.captured_alt': 'صورة ملتقطة',
    'cropper.drag_hint': 'اسحب لتحديد منطقة القص (اختياري)',
    'storage.banner.title': 'قد يحذف المتصفح هذه المستندات',
    'storage.banner.body': 'قد يحدث هذا عند امتلاء مساحة الجهاز. احفظ نسخة احتياطية للأمان.',
    'storage.banner.settings': 'الإعدادات',
    'storage.banner.dismiss': 'إخفاء',
    'errors.camera_permission': 'تم حظر الوصول للكاميرا. اسمح بإذن الكاميرا ثم أعد المحاولة.',
    'errors.camera_unavailable': 'لا توجد كاميرا متاحة على هذا الجهاز.',
    'errors.camera_busy': 'الكاميرا قيد الاستخدام من تطبيق آخر. أغلقه ثم أعد المحاولة.',
    'errors.camera_constraints': 'هذه الكاميرا لا تعمل مع Lens.',
    'errors.native_file_access': 'تعذّر فتح هذا الملف. اختره مرة أخرى، أو انقله إلى مجلد آخر أولًا.',
    'errors.pdf_font_load_failed': 'تعذّر تحميل الخط العربي ({{status}}).',
    'errors.pdf_font_invalid': 'الخط العربي تالف. أعد تثبيت Lens ثم حاول مرة أخرى.',
    'errors.pdf_arabic_font_required': 'النص العربي في ملف PDF يحتاج إلى الخط العربي. أعد تثبيت Lens ثم حاول مرة أخرى.',
    'errors.pdf_arabic_line_font_required': 'النص العربي في ملف PDF يحتاج إلى الخط العربي. أعد تثبيت Lens ثم حاول مرة أخرى.',
    'errors.pdf_generate_page_failed': 'فشل إنشاء PDF في الصفحة {{page}}.',
    'errors.editor_bitmap_missing': 'تعذّر عرض الصفحة.',
    'errors.editor_encode_master_failed': 'تعذّر حفظ الصفحة.',
    'errors.editor_master_missing': 'تعذّر حفظ الصفحة.',
    'errors.editor_worker_crashed': 'تعذّرت معالجة الصورة (ربما هي أكبر مما يتحمله هذا الهاتف). حاول مرة أخرى.',
    'errors.background': 'حدث خطأ ما. حاول مرة أخرى.',
    'errors.editor_thumb_missing': 'تعذّر حفظ الصفحة.',
    'errors.editor_encode_share_failed': 'تعذّر تجهيز الصفحة للمشاركة.',
    'errors.editor_share_missing': 'تعذّر تجهيز الصفحة للمشاركة.',
    'seo.app_name': 'عدسة الصحيفة',
    'seo.page_title': 'عدسة الصحيفة: ماسح ضوئي مجاني للمستندات، بلا إنترنت وبلا إعلانات',
    'seo.default_description': 'ماسح ضوئي مجاني للمستندات بلا إعلانات وبلا حساب. حوّل الأوراق إلى PDF واقرأ النص (OCR) بدون إنترنت. مستنداتك تبقى على جهازك.',
    'seo.keywords': 'ماسح خاص, OCR بدون إنترنت, محلي بالكامل, نسخة احتياطية مشفرة, بدون سحابة',
    'seo.locale': 'ar_AR',
    'seo.locale_alt': 'en_US',
    'library.page_count_one': 'صفحة واحدة',
    'library.page_count_other': 'عدد الصفحات: {{count}}',
    'scan.picker_error': 'تعذّر فتح منتقي الملفات: {{error}}',
    'common.stop': 'إيقاف المراجعة',
    'common.unsort': 'إزالة المجلد',
    'common.share_now': 'مشاركة',
    'library.delete_folder_title': 'إزالة المجلد؟',
    'library.delete_folder_body': 'تبقى المستندات التي في "{{folder}}" في مكتبتك، بلا مجلد.',
    'library.folder_removed': 'أُزيل المجلد "{{folder}}"',
    'library.moved_out': 'أُخرجت المستندات من المجلد',
    'library.moved_to': 'نُقل إلى "{{folder}}"',
    'library.move_to_folder': 'نقل إلى مجلد',
    'library.move_confirm': 'نقل',
    'library.group_by_folder_title': 'عرض حسب المجلد',
    'library.select_title': 'تحديد',
    'library.unsort_folder_title': 'إزالة المجلد',
    'library.protect_data': 'احمِ بياناتك',
    'library.protect_body': 'المستندات المحفوظة على هذا الجهاز فقط: {{count}}. إذا فُقد الجهاز أو مُحيت بياناته، ستضيع إلى الأبد.',
    'library.create_backup': 'أنشئ نسخة احتياطية مشفّرة الآن ←',
    'doc.share_failed_zip': 'فشلت المشاركة. جرّب مشاركة الصفحات واحدة واحدة، أو صدّر ملف PDF.',
    'doc.browser_share_zip': 'لا يستطيع هذا المتصفح مشاركة عدة ملفات معًا. صدّر ملف PDF بدلًا من ذلك.',
    'settings.restore_incorrect_password': 'كلمة المرور غير صحيحة.',
    'settings.restore_corrupted_file': 'ملف النسخة الاحتياطية تالف أو غير مكتمل. لم تتغير مكتبتك.',
    'settings.restore_unsupported_version': 'إصدار هذه النسخة الاحتياطية غير مدعوم. حدّث Lens ثم أعد المحاولة.',
    'settings.erasing': 'جارٍ المحو...',
    'storage.risk.title': 'قائمة مستنداتك مفقودة',
    'storage.risk.body': 'الصفحات ما زالت على هذا الجهاز. افتح الإعدادات لاستعادتها.',
    'storage.risk.recover': 'استعادة',
    'storage.audit.auto_cleaned': 'نُظّفت ملفات متبقية ({{count}}).',
    'app.factory_reset': 'محو كل شيء',
    'errors.render': 'خطأ في العرض',
    'errors.generic': 'خطأ',
    'settings.factory_reset_title': 'محو كل شيء؟',
    'settings.factory_reset_body': 'سيُمحى كل ما في Lens من مستندات وإعدادات. لا يمكن التراجع.',
    'settings.factory_reset_confirm': 'محو كل شيء',
    'errors.opfs_security': 'التخزين المحلي محظور في وضع المتصفح هذا. اخرج من وضع التصفح الخاص وحاول مرة أخرى.',
    'undo.undo': 'تراجع',
    'undo.doc_deleted': 'حُذف المستند',
    'undo.docs_deleted': 'المستندات المحذوفة: {{count}}',
    'undo.page_deleted': 'حُذفت الصفحة',
    'undo.pages_deleted': 'الصفحات المحذوفة: {{count}}',
    'doc.sign_with_signer': 'التوقيع عبر Signer',
    'doc.ocr_reading': 'جارٍ قراءة النص…',
    'doc.ocr_failed': 'تعذّرت قراءة نص بعض الصفحات.',
    'doc.folder_new': 'مجلد جديد…',
} as const;

type LocaleDefinition = {
    label: string;
    dir: TextDirection;
    messages: Record<string, string>;
};

const LOCALES = {
    en: {
        label: 'English',
        dir: 'ltr',
        messages: EN_MESSAGES,
    },
    ar: {
        label: 'العربية',
        dir: 'rtl',
        messages: AR_MESSAGES,
    },
} as const satisfies Record<string, LocaleDefinition>;

export type LocaleCode = keyof typeof LOCALES;
export type LocaleKey = keyof typeof EN_MESSAGES;

function isLocaleCode(value: string): value is LocaleCode {
    return value in LOCALES;
}

class I18nService {
    private currentLocale: LocaleCode;

    constructor() {
        this.currentLocale = this.resolveInitialLocale();
        this.applyDocumentLocale();
    }

    private resolveInitialLocale(): LocaleCode {
        const fromUrl = this.resolveLocaleFromUrl();
        if (fromUrl) return fromUrl;
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (stored && isLocaleCode(stored)) return stored;
        } catch {
            // Ignore storage access errors (e.g. restrictive browser mode).
        }
        if (typeof navigator !== 'undefined') {
            const browser = navigator.language?.toLowerCase() || '';
            if (browser.startsWith('ar')) return 'ar';
        }
        return DEFAULT_LOCALE;
    }

    private resolveLocaleFromUrl(): LocaleCode | null {
        try {
            if (typeof window === 'undefined') return null;
            const search = new URLSearchParams(window.location.search);
            const direct = search.get('lang');
            if (direct && isLocaleCode(direct)) return direct;

            const hash = window.location.hash || '';
            const idx = hash.indexOf('?');
            if (idx >= 0) {
                const hashSearch = new URLSearchParams(hash.slice(idx + 1));
                const hashLang = hashSearch.get('lang');
                if (hashLang && isLocaleCode(hashLang)) return hashLang;
            }
        } catch {
            // Ignore malformed URL params.
        }
        return null;
    }

    private applyDocumentLocale(): void {
        if (typeof document === 'undefined') return;
        const html = document.documentElement;
        const def = LOCALES[this.currentLocale];
        html.lang = this.currentLocale;
        html.dir = def.dir;
    }

    t(key: LocaleKey, params?: Record<string, string | number>): string {
        const messages = LOCALES[this.currentLocale].messages;
        const fallback = LOCALES[DEFAULT_LOCALE].messages;
        let text: string = messages[key] || fallback[key] || key;
        if (params) {
            for (const [k, v] of Object.entries(params)) {
                text = text.split(`{{${k}}}`).join(String(v)); // every one, and "$" in a value is plain text
            }
        }
        return text;
    }

    setLocale(locale: string): boolean {
        if (!isLocaleCode(locale)) return false;
        this.currentLocale = locale;
        try {
            localStorage.setItem(STORAGE_KEY, locale);
        } catch {
            // Ignore storage write failures; locale still applies for this session.
        }
        try {
            if (typeof window !== 'undefined') {
                const url = new URL(window.location.href);
                url.searchParams.set('lang', locale);
                window.history.replaceState(null, '', url.toString());
            }
        } catch {
            // Ignore URL update failures; locale state is still applied.
        }
        this.applyDocumentLocale();
        window.dispatchEvent(new CustomEvent('sahifah-locale-changed', {detail: {locale}}));
        return true;
    }

    getLocale(): LocaleCode {
        return this.currentLocale;
    }

    getDirection(locale: LocaleCode = this.currentLocale): TextDirection {
        return LOCALES[locale].dir;
    }

    getAvailableLocales(): Array<{ code: LocaleCode; label: string; dir: TextDirection }> {
        return (Object.keys(LOCALES) as LocaleCode[]).map(code => ({
            code,
            label: LOCALES[code].label,
            dir: LOCALES[code].dir,
        }));
    }
}

export const i18n = new I18nService();
export const t = (key: LocaleKey, params?: Record<string, string | number>) => i18n.t(key, params);
