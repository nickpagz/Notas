<?php
/**
 * Follow-ups block: the note's place in a set of follow-ups (see inc/follow-ups.php).
 *
 * @package Notas
 */

$notas_post_id = isset( $block->context['postId'] ) ? (int) $block->context['postId'] : get_the_ID();
$notas_parent  = $notas_post_id ? notas_follow_up_parent( $notas_post_id ) : null;

if ( $notas_parent ) :
	$notas_title = get_the_title( $notas_parent );
	?>
	<p <?php echo get_block_wrapper_attributes( array( 'class' => 'is-follow-up' ) ); ?>>
		<svg class="wp-block-notas-follow-ups__icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M9.5 8.5 5 13l4.5 4.5M5 13h9.5a4.5 4.5 0 0 0 4.5-4.5V5"/></svg>
		<span>
			<?php esc_html_e( 'Follow-up to', 'notas' ); ?>
			<a class="wp-block-notas-follow-ups__link" href="<?php echo esc_url( get_permalink( $notas_parent ) ); ?>"><?php echo esc_html( '' !== $notas_title ? wp_strip_all_tags( $notas_title ) : __( 'Untitled note', 'notas' ) ); ?></a>
		</span>
	</p>
	<?php
	return;
endif;

$notas_follow_ups = $notas_post_id ? notas_follow_ups( $notas_post_id ) : array();
if ( ! $notas_follow_ups ) {
	return;
}
?>
<details <?php echo get_block_wrapper_attributes( array( 'class' => 'has-follow-ups' ) ); ?>>
	<summary>
		<svg class="wp-block-notas-follow-ups__chevron" viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false"><path d="M9 6.5v11l8-5.5z"/></svg>
		<?php
		/* translators: %s: number of follow-ups */
		echo esc_html( sprintf( _n( '%s follow-up', '%s follow-ups', count( $notas_follow_ups ), 'notas' ), number_format_i18n( count( $notas_follow_ups ) ) ) );
		?>
	</summary>
	<ul class="wp-block-notas-follow-ups__list">
		<?php foreach ( $notas_follow_ups as $notas_follow_up ) : ?>
			<?php $notas_title = get_the_title( $notas_follow_up ); ?>
			<li>
				<a class="wp-block-notas-follow-ups__link" href="<?php echo esc_url( get_permalink( $notas_follow_up ) ); ?>"><?php echo esc_html( '' !== $notas_title ? wp_strip_all_tags( $notas_title ) : __( 'Untitled note', 'notas' ) ); ?></a>
				<time datetime="<?php echo esc_attr( get_post_modified_time( 'c', false, $notas_follow_up ) ); ?>"><?php echo esc_html( get_post_modified_time( 'M j, Y', false, $notas_follow_up, true ) ); ?></time>
			</li>
		<?php endforeach; ?>
	</ul>
</details>
