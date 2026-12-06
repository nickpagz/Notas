<?php
/**
 * Group Follow-ups Toggle block.
 *
 * The grouping is applied before the page is drawn by the head script in
 * inc/follow-ups.php; view.js switches it and remembers the choice. Until a
 * note follows up on another there's nothing to group, so there's no button.
 *
 * @package Notas
 */

if ( ! notas_site_has_follow_ups() ) {
	return;
}

$notas_toggle_label = __( 'Group follow-ups', 'notas' );
?>
<div <?php echo get_block_wrapper_attributes(); ?>>
	<button type="button" class="wp-block-notas-group-toggle__button" aria-pressed="false" aria-label="<?php echo esc_attr( $notas_toggle_label ); ?>" title="<?php echo esc_attr( $notas_toggle_label ); ?>">
		<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4.5 6h15M11 12h8.5M11 18h8.5M6.5 8.5V16a2 2 0 0 0 2 2M6.5 12h2"/></svg>
	</button>
</div>
