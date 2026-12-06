<?php
/**
 * Title: Note List Sidebar
 * Slug: notas/sidebar-grouped-posts
 * Categories: notas
 * Inserter: no
 *
 * Masthead, search and the date-grouped note list. Notes load via AJAX
 * with infinite scroll; see assets/js/search.js.
 *
 * @package Notas
 */
?>
<!-- wp:group {"className":"notas-masthead","style":{"spacing":{"padding":{"right":"8px","left":"8px"},"blockGap":"0"}},"layout":{"type":"default"}} -->
<div class="wp-block-group notas-masthead" style="padding-right:8px;padding-left:8px">
	<!-- wp:site-title {"level":0} /-->

	<!-- wp:site-tagline {"style":{"spacing":{"margin":{"top":"2px"}}}} /-->

	<!-- wp:group {"className":"notas-toolbar","style":{"spacing":{"margin":{"top":"14px"},"blockGap":"4px"}},"layout":{"type":"flex","flexWrap":"nowrap"}} -->
	<div class="wp-block-group notas-toolbar" style="margin-top:14px">
		<!-- wp:navigation {"overlayMenu":"always","icon":"menu","overlayBackgroundColor":"surface","overlayTextColor":"contrast","className":"notas-menu","layout":{"type":"flex","orientation":"vertical"}} /-->

		<!-- wp:notas/color-scheme-toggle /-->

		<!-- wp:notas/group-toggle /-->

		<!-- wp:search {"label":"Search notes","showLabel":false,"placeholder":"Search","buttonText":"Search","buttonPosition":"button-inside","buttonUseIcon":true,"className":"notas-search"} /-->
	</div>
	<!-- /wp:group -->
</div>
<!-- /wp:group -->

<!-- wp:group {"anchor":"notas-posts-container","className":"notas-note-list","layout":{"type":"default"}} -->
<div id="notas-posts-container" class="wp-block-group notas-note-list"></div>
<!-- /wp:group -->

<!-- wp:paragraph {"anchor":"notas-loading-indicator","className":"notas-list-status","textColor":"secondary","fontSize":"small"} -->
<p id="notas-loading-indicator" class="notas-list-status has-secondary-color has-text-color has-small-font-size"><?php esc_html_e( 'Loading more notes…', 'notas' ); ?></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph {"anchor":"notas-end-message","className":"notas-list-status","textColor":"secondary","fontSize":"small"} -->
<p id="notas-end-message" class="notas-list-status has-secondary-color has-text-color has-small-font-size"><?php esc_html_e( 'That’s every note.', 'notas' ); ?></p>
<!-- /wp:paragraph -->
