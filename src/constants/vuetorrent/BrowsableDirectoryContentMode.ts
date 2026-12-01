import { DirectoryContentMode } from '@/constants/qbit'

/**
 * ServerPathField navigation relies on subdirectories being present in the
 * server's response to let the user browse into them.
 */
export type BrowsableDirectoryContentMode = Exclude<DirectoryContentMode, DirectoryContentMode.ONLY_FILES>
