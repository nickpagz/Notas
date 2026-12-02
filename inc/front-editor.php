<?php
/**
 * Front-end editing: edit a note in place in the reading pane.
 *
 * Modelled on Taha Paksu's Frontend Block Editor: a small editor built from
 * core's block editor packages (no wp-admin, no iframe), so the note looks
 * the same while you edit it. Notas-specific parts: it works on notes
 * loaded by AJAX navigation, saves quietly while you type with one
 * revision per editing session, and refuses to overwrite a note that
 * changed elsewhere since you started.
 *
 * @package Notas
 */

// Mark notes the current user can edit, so the Edit button only shows on those.
// Body classes travel with AJAX navigation (see assets/js/post-navigation.js).
if ( ! function_exists( 'notas_front_editor_body_class' ) ) :
	function notas_front_editor_body_class( $classes ) {
		$note_id = notas_current_note_id();
		if ( $note_id && current_user_can( 'edit_post', $note_id ) ) {
			$classes[] = 'notas-can-edit';
		}
		return $classes;
	}
endif;
add_filter( 'body_class', 'notas_front_editor_body_class' );

// Load the editor for anyone who can edit posts.
if ( ! function_exists( 'notas_enqueue_front_editor' ) ) :
	function notas_enqueue_front_editor() {
		if ( is_admin() || ! current_user_can( 'edit_posts' ) ) {
			return;
		}

		$settings = get_block_editor_settings(
			array(),
			new WP_Block_Editor_Context( array( 'name' => 'notas/front-editor' ) )
		);

		// The page already has the theme's styles; the editor isn't iframed.
		unset( $settings['styles'], $settings['defaultEditorStyles'], $settings['__unstableResolvedAssets'] );

		// Block definitions and categories, as wp-admin provides them.
		if ( ! function_exists( 'get_block_editor_server_block_settings' ) ) {
			require_once ABSPATH . 'wp-admin/includes/post.php';
		}
		wp_add_inline_script(
			'wp-blocks',
			sprintf(
				'wp.blocks.setCategories( %s ); wp.blocks.unstable__bootstrapServerSideBlockDefinitions( %s );',
				wp_json_encode( $settings['blockCategories'] ?? get_default_block_categories() ),
				wp_json_encode( get_block_editor_server_block_settings() )
			)
		);

		// Editor scripts for blocks registered on the server, such as the Checklist.
		foreach ( WP_Block_Type_Registry::get_instance()->get_all_registered() as $block_type ) {
			foreach ( $block_type->editor_script_handles as $handle ) {
				wp_enqueue_script( $handle );
			}
		}

		// The Media Library for image, gallery and file blocks.
		wp_enqueue_media();

		wp_enqueue_script(
			'notas-front-editor',
			get_template_directory_uri() . '/assets/js/front-editor.js',
			array(
				'wp-api-fetch',
				'wp-block-editor',
				'wp-block-library',
				'wp-blocks',
				'wp-components',
				'wp-core-data',
				'wp-data',
				'wp-element',
				'wp-format-library',
				'wp-hooks',
				'wp-i18n',
				'wp-keyboard-shortcuts',
				'wp-media-utils',
			),
			(string) filemtime( get_theme_file_path( 'assets/js/front-editor.js' ) ),
			true
		);
		wp_set_script_translations( 'notas-front-editor', 'notas' );

		wp_enqueue_style(
			'notas-front-editor',
			get_template_directory_uri() . '/assets/css/front-editor.css',
			array(),
			(string) filemtime( get_theme_file_path( 'assets/css/front-editor.css' ) )
		);

		// Editor UI styles load when editing starts, so they never touch the page otherwise.
		$editor_styles = array();
		foreach ( array( 'wp-components', 'wp-block-editor', 'wp-format-library' ) as $handle ) {
			$style = wp_styles()->registered[ $handle ] ?? null;
			if ( $style && $style->src ) {
				$src = $style->src;
				if ( 0 === strpos( $src, '/' ) && 0 !== strpos( $src, '//' ) ) {
					$src = site_url( $src );
				}
				$editor_styles[ $handle ] = add_query_arg( 'ver', $style->ver ? $style->ver : get_bloginfo( 'version' ), $src );
			}
		}

		wp_add_inline_script(
			'notas-front-editor',
			'window.notasFrontEditor = ' . wp_json_encode(
				array(
					'settings'     => $settings,
					'editorStyles' => $editor_styles,
				)
			) . ';',
			'before'
		);
	}
endif;
add_action( 'wp_enqueue_scripts', 'notas_enqueue_front_editor' );

// While you type, the editor saves with ?notas_quiet_save=1: those saves skip
// the revision. Pressing Done saves once more without it, leaving one revision
// for the whole editing session.
if ( ! function_exists( 'notas_front_editor_quiet_save' ) ) :
	function notas_front_editor_quiet_save( $response, $handler, $request ) {
		if (
			$request->get_param( 'notas_quiet_save' )
			&& 'POST' === $request->get_method()
			&& preg_match( '#^/wp/v2/(posts|pages)/\d+$#', $request->get_route() )
		) {
			remove_action( 'post_updated', 'wp_save_post_revision', 10 );
			add_filter( 'rest_request_after_callbacks', 'notas_front_editor_restore_revisions', 10, 1 );
		}
		return $response;
	}
endif;
add_filter( 'rest_request_before_callbacks', 'notas_front_editor_quiet_save', 10, 3 );

if ( ! function_exists( 'notas_front_editor_restore_revisions' ) ) :
	function notas_front_editor_restore_revisions( $response ) {
		add_action( 'post_updated', 'wp_save_post_revision', 10, 1 );
		remove_filter( 'rest_request_after_callbacks', 'notas_front_editor_restore_revisions', 10 );
		return $response;
	}
endif;
