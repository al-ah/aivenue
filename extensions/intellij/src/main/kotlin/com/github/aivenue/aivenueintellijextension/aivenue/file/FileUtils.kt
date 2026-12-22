package com.github.aivenue.aivenueintellijextension.aivenue.file

import com.github.aivenue.aivenueintellijextension.FileStats
import com.github.aivenue.aivenueintellijextension.FileType
import com.github.aivenue.aivenueintellijextension.aivenue.UriUtils
import com.intellij.openapi.application.runReadAction
import com.intellij.openapi.application.runWriteAction
import com.intellij.openapi.diagnostic.Logger
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.FileEditorManager
import com.intellij.openapi.project.Project
import com.intellij.openapi.util.TextRange
import com.intellij.openapi.vfs.LocalFileSystem
import com.intellij.openapi.vfs.VfsUtil
import com.intellij.openapi.vfs.VfsUtilCore
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.openapi.vfs.VirtualFileManager
import java.util.Base64
import kotlin.math.min


class FileUtils(
    private val project: Project,
) {
    fun fileExists(fileUri: String): Boolean =
        findFile(fileUri) != null

    fun writeFile(fileUri: String, content: String) {
        // Decoded, so "%20" in the URI becomes a space instead of a folder
        // literally named "My%20Project"
        val path = UriUtils.uriToLocalPathOrNull(fileUri)
            ?.replace('\\', '/')
            ?: VfsUtilCore.urlToPath(fileUri)
        val pathDirectory = VfsUtil.getParentDir(path)
            ?: return LOG.warn("Parent directory is null for $path")
        val vfsDirectory = VfsUtil.createDirectories(pathDirectory)
            ?: return LOG.warn("Could not create directories for $path")
        val pathFilename = VfsUtil.extractFileName(path)
            ?: return LOG.warn("Could not get filename for $path")
        runWriteAction {
            val newFile = vfsDirectory.createChildData(this, pathFilename)
            VfsUtil.saveText(newFile, content)
        }
    }

    fun removeFile(fileUri: String) {
        val found = findFile(fileUri)
            ?: return LOG.warn("File not found: $fileUri")
        runWriteAction {
            found.delete(this)
        }
    }

    fun listDir(fileUri: String): List<List<Any>> {
        val found = findFile(fileUri)
            ?: return emptyList()
        if (!found.isDirectory)
            return emptyList()
        return found.children.map { file ->
            val fileType = if (file.isDirectory)
                FileType.DIRECTORY.value
            else
                FileType.FILE.value
            listOf(file.name, fileType)
        }
    }

    fun readFile(fileUri: String, maxLength: Int = 100_000): String {
        val found = findFile(fileUri)
            ?: return ""
        val text = runReadAction {
            // note: document (if exists) is more up-to-date than VFS
            readDocument(found, maxLength) ?: VfsUtil.loadText(found, maxLength)
        }
        return normalizeLineEndings(text)
    }

    fun readFileBase64(fileUri: String, maxBytes: Int = 10 * 1024 * 1024): String {
        val found = findFile(fileUri)
            ?: return ""
        if (found.isDirectory || found.length > maxBytes) {
            return ""
        }
        return try {
            val bytes = runReadAction { found.contentsToByteArray() }
            Base64.getEncoder().encodeToString(bytes)
        } catch (e: Exception) {
            LOG.warn("Could not read image file $fileUri: ${e.message}")
            ""
        }
    }

    fun openFile(fileUri: String) {
        val found = findFile(fileUri)
            ?: return
        FileEditorManager.getInstance(project).openFile(found, true)
    }

    fun saveFile(fileUri: String) {
        val found = findFile(fileUri)
            ?: return
        val manager = FileDocumentManager.getInstance()
        val document = manager.getDocument(found)
            ?: return
        manager.saveDocument(document)
    }

    fun getFileStats(fileUris: List<String>): Map<String, FileStats> =
        fileUris.mapNotNull { fileUri ->
            val file = findFile(fileUri)
                ?: return@mapNotNull null
            fileUri to FileStats(file.timeStamp, file.length)
        }.toMap()

    private fun findFile(fileUri: String): VirtualFile? {
        val noParams = fileUri.substringBefore("?")
        val normalizedAuthority = normalizeWindowsAuthority(noParams)
        return VirtualFileManager.getInstance()
            .refreshAndFindFileByUrl(normalizedAuthority)
            // VFS URLs are not percent-encoded; retry with the decoded path
            ?: UriUtils.uriToLocalPathOrNull(normalizedAuthority)
                ?.let { LocalFileSystem.getInstance().refreshAndFindFileByPath(it.replace('\\', '/')) }
    }

    private fun readDocument(file: VirtualFile, maxLength: Int): String? {
        val document = FileDocumentManager.getInstance().getDocument(file)
            ?: return null
        val length = min(document.textLength, maxLength)
        return document.getText(TextRange(0, length))
    }

    private fun normalizeLineEndings(text: String) =
        text.replace("\r\n", "\n")
            .replace("\r", "\n")

    private fun normalizeWindowsAuthority(fileUri: String): String {
        val authorityPrefix = "file://"
        val noAuthorityPrefix = "file:///"
        if (fileUri.startsWith(authorityPrefix) && !fileUri.startsWith(noAuthorityPrefix)) {
            val path = fileUri.substringAfter(authorityPrefix)
            return "$noAuthorityPrefix$path"
        }
        return fileUri
    }

    private companion object {
        private val LOG = Logger.getInstance(FileUtils::class.java)
    }
}