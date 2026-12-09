package expo.modules.swipelist

import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Done
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.views.ComposeProps
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.URL

/** Rows come over as one JSON string (see modules/swipe-list/index.ts). */
data class SwipeListProps(val rowsJson: String = "[]") : ComposeProps

data class SwipeAction(val label: String, val icon: String, val color: Color)

data class SwipeRow(
  val id: String,
  val title: String,
  val lines: List<String>,
  val badge: String?,
  val badgeColor: Color?,
  val avatarUri: String?,
  val checked: Boolean,
  val unread: Boolean,
  /** A notification: laid out like the toned cards, even when plain. */
  val notification: Boolean,
  val tappable: Boolean,
  /** A small colour dot before the title (e.g. an expense's category). */
  val dotColor: Color?,
  /** The list is in select mode: checkboxes, no swipes, taps toggle. */
  val selecting: Boolean,
  val selected: Boolean,
  /** A coloured row (the savings advice): its background and text colours. */
  val background: Color?,
  val textColor: Color?,
  /** A button under the lines (e.g. "Change Goal to 29%"). */
  val buttonLabel: String?,
  val leading: SwipeAction?,
  val trailing: SwipeAction?,
)

private fun parseColor(value: String?): Color? =
  value?.let { runCatching { Color(android.graphics.Color.parseColor(it)) }.getOrNull() }

private fun JSONObject.str(name: String): String? =
  if (has(name) && !isNull(name)) getString(name) else null

private fun parseAction(o: JSONObject?): SwipeAction? = o?.let {
  SwipeAction(it.optString("label"), it.optString("icon"), parseColor(it.str("color")) ?: Color(0xFF0066E0))
}

private fun parseRows(json: String): List<SwipeRow> {
  val arr = runCatching { JSONArray(json) }.getOrNull() ?: return emptyList()
  return (0 until arr.length()).map { i ->
    val o = arr.getJSONObject(i)
    val lines = o.optJSONArray("lines")
    SwipeRow(
      id = o.optString("id"),
      title = o.optString("title"),
      lines = if (lines == null) emptyList() else (0 until lines.length()).map { lines.getString(it) },
      badge = o.str("badge"),
      badgeColor = parseColor(o.str("badgeColor")),
      avatarUri = o.str("avatarUri"),
      checked = o.optBoolean("checked"),
      unread = o.optBoolean("unread"),
      notification = o.has("unread"),
      tappable = o.optBoolean("tappable"),
      dotColor = parseColor(o.str("dotColor")),
      selecting = o.optBoolean("selecting"),
      selected = o.optBoolean("selected"),
      background = parseColor(o.str("background")),
      textColor = parseColor(o.str("textColor")),
      buttonLabel = o.str("buttonLabel"),
      leading = parseAction(o.optJSONObject("leading")),
      trailing = parseAction(o.optJSONObject("trailing")),
    )
  }
}

private fun iconFor(name: String): ImageVector = when (name) {
  "delete" -> Icons.Filled.Delete
  "edit" -> Icons.Filled.Edit
  "share" -> Icons.Filled.Share
  "leave" -> Icons.AutoMirrored.Filled.ExitToApp
  "read" -> Icons.Filled.Done
  "unread" -> Icons.Filled.Email
  else -> Icons.Filled.Check
}

private val Ink = Color(0xFF111827)
private val Muted = Color(0xFF6B7280)
private val Brand = Color(0xFF0066E0)
private val Divider = Color(0xFFF3F4F6)

/** An avatar preset: an http(s) URL in development, a drawable name in release. */
@Composable
private fun AvatarImage(uri: String) {
  val context = LocalContext.current
  val bitmap by produceState<Bitmap?>(null, uri) {
    value = withContext(Dispatchers.IO) {
      runCatching {
        if (uri.startsWith("http") || uri.startsWith("file:")) {
          URL(uri).openStream().use { BitmapFactory.decodeStream(it) }
        } else {
          val id = context.resources.getIdentifier(uri, "drawable", context.packageName)
          if (id == 0) null else BitmapFactory.decodeResource(context.resources, id)
        }
      }.getOrNull()
    }
  }
  val modifier = Modifier.size(36.dp).clip(CircleShape)
  bitmap?.let {
    Image(it.asImageBitmap(), contentDescription = null, modifier = modifier, contentScale = ContentScale.Crop)
  } ?: Box(modifier.background(Divider))
}

@Composable
private fun ActionBackground(action: SwipeAction?, alignEnd: Boolean) {
  if (action == null) return
  Row(
    modifier = Modifier.fillMaxSize().background(action.color).padding(horizontal = 24.dp),
    horizontalArrangement = if (alignEnd) Arrangement.End else Arrangement.Start,
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Icon(iconFor(action.icon), contentDescription = action.label, tint = Color.White)
  }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun RowContent(row: SwipeRow, onPress: () -> Unit, onLongPress: () -> Unit, onButton: () -> Unit) {
  val highlighted = row.unread || (row.selecting && row.selected)
  ListItem(
    modifier = if (row.tappable || row.selecting) {
      Modifier.combinedClickable(onClick = onPress, onLongClick = if (row.selecting) null else onLongPress)
    } else {
      Modifier
    },
    colors = ListItemDefaults.colors(
      containerColor = row.background ?: if (highlighted) Color(0xFFF0F6FF) else Color.White,
    ),
    leadingContent = when {
      // Taps on the row toggle it, so the box itself doesn't take clicks.
      row.selecting -> ({ Checkbox(checked = row.selected, onCheckedChange = null) })
      row.avatarUri != null -> ({ AvatarImage(row.avatarUri) })
      row.dotColor != null -> ({ Box(Modifier.size(10.dp).clip(CircleShape).background(row.dotColor)) })
      row.unread -> ({ Box(Modifier.size(8.dp).clip(CircleShape).background(Color(0xFF3B82F6))) })
      else -> null
    },
    headlineContent = {
      Text(
        row.title,
        color = row.textColor ?: Ink,
        fontWeight = if (row.textColor != null) FontWeight.SemiBold else FontWeight.Medium,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
      )
    },
    supportingContent = if (row.lines.isEmpty() && row.buttonLabel == null) null else ({
      Column {
        row.lines.forEach { Text(it, color = row.textColor ?: Muted, fontSize = 14.sp) }
        row.buttonLabel?.let { label ->
          Button(
            onClick = onButton,
            colors = ButtonDefaults.buttonColors(containerColor = Brand, contentColor = Color.White),
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
            modifier = Modifier.padding(top = 10.dp),
          ) {
            Text(label, fontSize = 14.sp, fontWeight = FontWeight.Medium)
          }
        }
      }
    }),
    trailingContent = when {
      row.badge != null -> ({ Text(row.badge, color = row.badgeColor ?: Muted, fontSize = 12.sp, fontWeight = FontWeight.Medium) })
      row.checked -> ({ Icon(Icons.Filled.Check, contentDescription = "Selected", tint = Brand) })
      else -> null
    },
  )
}

/** A coloured row (an invite, the savings advice), laid out like the web
 *  drawer: picture or icon and title on one line, then the lines and the
 *  button starting at the picture's left edge. */
@Composable
private fun TonedRowContent(row: SwipeRow, onButton: () -> Unit) {
  val text = row.textColor ?: Ink
  Column(
    Modifier
      .fillMaxWidth()
      .background(row.background ?: if (row.unread) Color(0xFFF0F6FF) else Color.White)
      .padding(horizontal = 20.dp, vertical = 16.dp),
  ) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      if (row.unread) {
        Box(Modifier.size(8.dp).clip(CircleShape).background(Color(0xFF3B82F6)))
        Spacer(Modifier.width(8.dp))
      }
      row.avatarUri?.let {
        AvatarImage(it)
        Spacer(Modifier.width(12.dp))
      }
      Text(row.title, color = text, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
    }
    row.lines.forEachIndexed { i, line ->
      Text(
        line,
        // Plain notifications keep their body grey, like the web.
        color = row.textColor ?: Muted,
        fontSize = 14.sp,
        modifier = if (i == 0) Modifier.padding(top = 8.dp) else Modifier,
      )
    }
    row.buttonLabel?.let { label ->
      Button(
        onClick = onButton,
        colors = ButtonDefaults.buttonColors(containerColor = Brand, contentColor = Color.White),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
        modifier = Modifier.padding(top = 10.dp),
      ) {
        Text(label, fontSize = 14.sp, fontWeight = FontWeight.Medium)
      }
    }
  }
}

class SwipeListModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SwipeList")

    View<SwipeListProps>("SwipeListView") {
      val onRowPress by Event<Map<String, String>>()
      val onRowAction by Event<Map<String, String>>()
      val onRowLongPress by Event<Map<String, String>>()
      val onRowButton by Event<Map<String, String>>()

      Content { props ->
        val rows = remember(props.rowsJson) { parseRows(props.rowsJson) }
        Column(Modifier.fillMaxWidth()) {
          rows.forEachIndexed { index, row ->
            key(row.id) {
              val state = rememberSwipeToDismissBoxState()
              val scope = rememberCoroutineScope()
              SwipeToDismissBox(
                state = state,
                enableDismissFromStartToEnd = row.leading != null && !row.selecting,
                enableDismissFromEndToStart = row.trailing != null && !row.selecting,
                // A full swipe runs that side's action, then the row settles
                // back; the list's data decides whether it stays.
                onDismiss = { value ->
                  val edge = if (value == SwipeToDismissBoxValue.StartToEnd) "leading" else "trailing"
                  if (value != SwipeToDismissBoxValue.Settled) onRowAction(mapOf("id" to row.id, "edge" to edge))
                  scope.launch { state.reset() }
                },
                backgroundContent = {
                  when (state.dismissDirection) {
                    SwipeToDismissBoxValue.StartToEnd -> ActionBackground(row.leading, alignEnd = false)
                    SwipeToDismissBoxValue.EndToStart -> ActionBackground(row.trailing, alignEnd = true)
                    else -> {}
                  }
                },
              ) {
                if (row.background != null || row.notification) {
                  TonedRowContent(row) { onRowButton(mapOf("id" to row.id)) }
                } else {
                  RowContent(
                    row,
                    onPress = { onRowPress(mapOf("id" to row.id)) },
                    onLongPress = { onRowLongPress(mapOf("id" to row.id)) },
                    onButton = { onRowButton(mapOf("id" to row.id)) },
                  )
                }
              }
              if (index < rows.lastIndex) HorizontalDivider(color = Divider)
            }
          }
        }
      }
    }
  }
}
